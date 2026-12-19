// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Sealcast
/// @notice Seals a video chunk by chunk on Monad and links a seller's packing video
///         to a buyer's unboxing video.
///
///  Proof model
///  - Start code: a recording opens with a recent block hash (shown on screen and read aloud),
///    so the video cannot have been recorded before that block.
///  - Chunk seals: each chunk's chained hash  h_i = sha256(h_{i-1} || chunk_i)  is sealed
///    while recording, so a chunk cannot have been changed after its seal block.
///  - Watermark: a second screen in frame shows a QR of the newest block (every ~0.3 s).
///    The verifier decodes it per frame and checks it against the chain off-chain.
///  - Shipments: packing and unboxing recordings share a shipment id; the buyer files an
///    outcome, which feeds an on-chain seller record.
///
///  Gas: individual seals are emitted as events (read by the verifier with eth_getLogs);
///  only the running head of the hash chain is kept in storage.
contract Sealcast {
    /// @dev Only the last 256 block hashes are readable from the EVM.
    uint256 public constant MAX_CODE_AGE = 256;
    /// @dev Upper bound for one batch, keeps a single tx small.
    uint256 public constant MAX_BATCH = 32;

    enum Role {
        Single,
        Packing,
        Unboxing
    }

    enum Outcome {
        Pending,
        Intact,
        Damaged
    }

    struct Recording {
        address owner;
        Role role;
        bool finished;
        uint32 sealCount;
        uint64 codeBlock; // block whose hash was shown as the start code
        uint64 startBlock; // block of start(), lower bound for log queries
        uint64 lastSealBlock;
        uint64 startedAt;
        uint64 finishedAt;
        uint64 totalBytes;
        bytes32 codeHash; // blockhash(codeBlock)
        bytes32 head; // latest chained chunk hash
        bytes32 shipmentId; // zero for Single
    }

    struct Shipment {
        address seller;
        uint256 packingId;
        uint256 unboxingId;
        Outcome outcome;
        uint64 reportedAt;
    }

    struct SellerRecord {
        uint32 shipped; // packing recordings finished
        uint32 intact;
        uint32 damaged;
    }

    uint256 public nextId = 1; // 0 means "none"

    mapping(uint256 => Recording) internal _recordings;
    mapping(bytes32 => Shipment) public shipments;
    mapping(address => SellerRecord) public sellers;
    /// @notice Lets the verify page find a recording from the file alone.
    mapping(bytes32 => uint256) public recordingByFirstHash;

    event Started(
        uint256 indexed id,
        address indexed owner,
        Role role,
        uint256 codeBlock,
        bytes32 codeHash,
        bytes32 indexed shipmentId
    );
    event Sealed(uint256 indexed id, uint256 indexed index, bytes32 hash, uint32 size);
    event Finished(uint256 indexed id, uint32 sealCount, bytes32 head, uint64 totalBytes);
    event OutcomeReported(bytes32 indexed shipmentId, address indexed seller, address indexed buyer, Outcome outcome);

    error CodeTooOld();
    error CodeFromFuture();
    error NotOwner();
    error AlreadyFinished();
    error NotFinished();
    error WrongIndex(uint256 expected, uint256 got);
    error EmptySeal();
    error BadBatch();
    error UnknownShipment();
    error ShipmentNotPacked();
    error ShipmentAlreadyOpened();
    error SellerCannotUnbox();
    error AlreadyReported();
    error NotBuyer();
    error NoSeals();
    error FirstHashUsed();

    // ------------------------------------------------------------------ start

    /// @notice Start a plain recording, or a seller's packing recording (creates a shipment).
    /// @param codeBlock Block number whose hash the app turned into the spoken start code.
    function start(uint256 codeBlock, bool packing) external returns (uint256 id, bytes32 shipmentId) {
        bytes32 codeHash = _checkCode(codeBlock);
        id = nextId++;
        if (packing) {
            shipmentId = keccak256(abi.encode(block.chainid, address(this), id, msg.sender, codeHash));
            Shipment storage s = shipments[shipmentId];
            s.seller = msg.sender;
            s.packingId = id;
        }
        _init(id, packing ? Role.Packing : Role.Single, codeBlock, codeHash, shipmentId);
    }

    /// @notice Buyer starts the unboxing recording of a parcel whose packing was sealed.
    function startUnboxing(uint256 codeBlock, bytes32 shipmentId) external returns (uint256 id) {
        Shipment storage s = shipments[shipmentId];
        if (s.packingId == 0) revert UnknownShipment();
        if (!_recordings[s.packingId].finished) revert ShipmentNotPacked();
        if (s.unboxingId != 0) revert ShipmentAlreadyOpened();
        if (msg.sender == s.seller) revert SellerCannotUnbox();
        bytes32 codeHash = _checkCode(codeBlock);
        id = nextId++;
        s.unboxingId = id;
        _init(id, Role.Unboxing, codeBlock, codeHash, shipmentId);
    }

    // ------------------------------------------------------------------ seal

    /// @notice Seal one chunk. Called about once per second while recording.
    function seal(uint256 id, uint256 index, bytes32 hash, uint32 size) external {
        Recording storage r = _writable(id);
        if (index != r.sealCount) revert WrongIndex(r.sealCount, index);
        _seal(r, id, index, hash, size);
        r.sealCount = uint32(index + 1);
        r.lastSealBlock = uint64(block.number);
    }

    /// @notice Seal several queued chunks at once (after a network drop, or to save gas).
    function sealBatch(uint256 id, uint256 firstIndex, bytes32[] calldata hashes, uint32[] calldata sizes) external {
        uint256 n = hashes.length;
        if (n == 0 || n != sizes.length || n > MAX_BATCH) revert BadBatch();
        Recording storage r = _writable(id);
        if (firstIndex != r.sealCount) revert WrongIndex(r.sealCount, firstIndex);
        for (uint256 i; i < n; ++i) {
            _seal(r, id, firstIndex + i, hashes[i], sizes[i]);
        }
        r.sealCount = uint32(firstIndex + n);
        r.lastSealBlock = uint64(block.number);
    }

    /// @notice Close the recording. Nothing can be added afterwards.
    function finish(uint256 id) external {
        Recording storage r = _writable(id);
        if (r.sealCount == 0) revert NoSeals();
        r.finished = true;
        r.finishedAt = uint64(block.timestamp);
        if (r.role == Role.Packing) {
            sellers[msg.sender].shipped += 1;
        }
        emit Finished(id, r.sealCount, r.head, r.totalBytes);
    }

    // ------------------------------------------------------------------ outcome

    /// @notice After a finished unboxing recording, the buyer reports whether the parcel arrived intact.
    function reportOutcome(bytes32 shipmentId, bool damaged) external {
        Shipment storage s = shipments[shipmentId];
        if (s.packingId == 0) revert UnknownShipment();
        Recording storage box = _recordings[s.unboxingId];
        if (s.unboxingId == 0 || box.owner != msg.sender) revert NotBuyer();
        if (!box.finished) revert NotFinished();
        if (s.outcome != Outcome.Pending) revert AlreadyReported();

        s.outcome = damaged ? Outcome.Damaged : Outcome.Intact;
        s.reportedAt = uint64(block.timestamp);
        SellerRecord storage rec = sellers[s.seller];
        if (damaged) rec.damaged += 1;
        else rec.intact += 1;
        emit OutcomeReported(shipmentId, s.seller, msg.sender, s.outcome);
    }

    // ------------------------------------------------------------------ views

    function getRecording(uint256 id) external view returns (Recording memory) {
        return _recordings[id];
    }

    /// @notice Everything the verify page needs about a parcel in one call.
    function getShipment(bytes32 shipmentId)
        external
        view
        returns (Shipment memory s, Recording memory packing, Recording memory unboxing, SellerRecord memory seller)
    {
        s = shipments[shipmentId];
        packing = _recordings[s.packingId];
        unboxing = _recordings[s.unboxingId];
        seller = sellers[s.seller];
    }

    // ------------------------------------------------------------------ internal

    function _checkCode(uint256 codeBlock) internal view returns (bytes32 h) {
        if (codeBlock >= block.number) revert CodeFromFuture();
        if (block.number - codeBlock > MAX_CODE_AGE) revert CodeTooOld();
        h = blockhash(codeBlock);
        if (h == bytes32(0)) revert CodeTooOld();
    }

    function _init(uint256 id, Role role, uint256 codeBlock, bytes32 codeHash, bytes32 shipmentId) internal {
        Recording storage r = _recordings[id];
        r.owner = msg.sender;
        r.role = role;
        r.codeBlock = uint64(codeBlock);
        r.startBlock = uint64(block.number);
        r.codeHash = codeHash;
        r.startedAt = uint64(block.timestamp);
        r.shipmentId = shipmentId;
        emit Started(id, msg.sender, role, codeBlock, codeHash, shipmentId);
    }

    function _writable(uint256 id) internal view returns (Recording storage r) {
        r = _recordings[id];
        if (r.owner != msg.sender) revert NotOwner();
        if (r.finished) revert AlreadyFinished();
    }

    function _seal(Recording storage r, uint256 id, uint256 index, bytes32 hash, uint32 size) internal {
        if (size == 0 || hash == bytes32(0)) revert EmptySeal();
        if (index == 0) {
            if (recordingByFirstHash[hash] != 0) revert FirstHashUsed();
            recordingByFirstHash[hash] = id;
        }
        r.head = hash;
        r.totalBytes += size;
        emit Sealed(id, index, hash, size);
    }
}
