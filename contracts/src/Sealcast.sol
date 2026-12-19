// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Sealcast
/// @notice Seals a video second by second on Monad.
///         - A recording starts from a recent block hash (the code read aloud on camera),
///           so the video cannot have been recorded before that block.
///         - Each chunk's chained hash is sealed as it is recorded,
///           so the video cannot have been changed after that seal.
///         - A seller's packing recording and a buyer's unboxing recording
///           can be linked through a shipment id.
contract Sealcast {
    /// @dev Only the last 256 block hashes are readable from the EVM.
    uint256 public constant MAX_CODE_AGE = 256;

    enum Role {
        Single, // plain recording
        Packing, // seller packs the parcel, creates a shipment
        Unboxing // buyer opens the parcel, joins a shipment
    }

    struct Recording {
        address owner;
        Role role;
        bool finished;
        uint32 sealCount;
        uint64 codeBlock; // block whose hash was shown as the start code
        uint64 startedAt; // block.timestamp at start
        uint64 finishedAt; // block.timestamp at finish
        bytes32 codeHash; // blockhash(codeBlock)
        bytes32 lastHash; // latest chained chunk hash
        bytes32 shipmentId; // zero for Single
    }

    struct Seal {
        bytes32 hash; // sha256(prevHash || chunkBytes), computed on the phone
        uint32 size; // chunk size in bytes, used to split the file when verifying
        uint64 blockNumber;
        uint64 timestamp;
    }

    struct Shipment {
        uint256 packingId;
        uint256 unboxingId; // 0 until the buyer starts
    }

    uint256 public nextId = 1; // id 0 means "none"

    mapping(uint256 => Recording) public recordings;
    mapping(uint256 => mapping(uint256 => Seal)) public seals;
    mapping(bytes32 => Shipment) public shipments;
    /// @notice Lets the verify page find a recording from the file alone.
    mapping(bytes32 => uint256) public recordingByFirstHash;

    event Started(uint256 indexed id, address indexed owner, Role role, uint256 codeBlock, bytes32 codeHash, bytes32 shipmentId);
    event Sealed(uint256 indexed id, uint256 indexed index, bytes32 hash, uint32 size);
    event Finished(uint256 indexed id, uint32 sealCount, bytes32 lastHash);

    error CodeTooOld();
    error CodeFromFuture();
    error NotOwner();
    error AlreadyFinished();
    error WrongIndex(uint256 expected, uint256 got);
    error EmptySeal();
    error UnknownShipment();
    error ShipmentNotPacked();
    error ShipmentAlreadyOpened();
    error NoSeals();
    error FirstHashUsed();

    /// @notice Start a plain recording or a seller's packing recording.
    /// @param codeBlock The block number whose hash the app turned into the spoken code.
    /// @param packing   true if this is a seller packing a parcel (creates a shipment id).
    function start(uint256 codeBlock, bool packing) external returns (uint256 id, bytes32 shipmentId) {
        bytes32 codeHash = _checkCode(codeBlock);
        id = nextId++;
        Role role = packing ? Role.Packing : Role.Single;
        if (packing) {
            shipmentId = keccak256(abi.encode(block.chainid, address(this), id, msg.sender, codeHash));
            shipments[shipmentId].packingId = id;
        }
        _init(id, role, codeBlock, codeHash, shipmentId);
    }

    /// @notice Buyer starts an unboxing recording for a parcel that was sealed while packing.
    function startUnboxing(uint256 codeBlock, bytes32 shipmentId) external returns (uint256 id) {
        Shipment storage s = shipments[shipmentId];
        if (s.packingId == 0) revert UnknownShipment();
        if (!recordings[s.packingId].finished) revert ShipmentNotPacked();
        if (s.unboxingId != 0) revert ShipmentAlreadyOpened();
        bytes32 codeHash = _checkCode(codeBlock);
        id = nextId++;
        s.unboxingId = id;
        _init(id, Role.Unboxing, codeBlock, codeHash, shipmentId);
    }

    /// @notice Seal the next chunk. Called about once per second while recording.
    function seal(uint256 id, uint256 index, bytes32 hash, uint32 size) external {
        Recording storage r = recordings[id];
        if (r.owner != msg.sender) revert NotOwner();
        if (r.finished) revert AlreadyFinished();
        if (index != r.sealCount) revert WrongIndex(r.sealCount, index);
        if (size == 0 || hash == bytes32(0)) revert EmptySeal();

        if (index == 0) {
            if (recordingByFirstHash[hash] != 0) revert FirstHashUsed();
            recordingByFirstHash[hash] = id;
        }

        seals[id][index] = Seal(hash, size, uint64(block.number), uint64(block.timestamp));
        r.sealCount = uint32(index + 1);
        r.lastHash = hash;
        emit Sealed(id, index, hash, size);
    }

    /// @notice Close the recording. Nothing can be added afterwards.
    function finish(uint256 id) external {
        Recording storage r = recordings[id];
        if (r.owner != msg.sender) revert NotOwner();
        if (r.finished) revert AlreadyFinished();
        if (r.sealCount == 0) revert NoSeals();
        r.finished = true;
        r.finishedAt = uint64(block.timestamp);
        emit Finished(id, r.sealCount, r.lastHash);
    }

    // ---------- views for the verify page ----------

    /// @notice All seals of a recording in one call.
    function getSeals(uint256 id) external view returns (Seal[] memory out) {
        uint256 n = recordings[id].sealCount;
        out = new Seal[](n);
        for (uint256 i; i < n; ++i) out[i] = seals[id][i];
    }

    function getRecording(uint256 id) external view returns (Recording memory) {
        return recordings[id];
    }

    // ---------- internal ----------

    function _checkCode(uint256 codeBlock) internal view returns (bytes32 h) {
        if (codeBlock >= block.number) revert CodeFromFuture();
        if (block.number - codeBlock > MAX_CODE_AGE) revert CodeTooOld();
        h = blockhash(codeBlock);
        if (h == bytes32(0)) revert CodeTooOld();
    }

    function _init(uint256 id, Role role, uint256 codeBlock, bytes32 codeHash, bytes32 shipmentId) internal {
        Recording storage r = recordings[id];
        r.owner = msg.sender;
        r.role = role;
        r.codeBlock = uint64(codeBlock);
        r.codeHash = codeHash;
        r.startedAt = uint64(block.timestamp);
        r.shipmentId = shipmentId;
        emit Started(id, msg.sender, role, codeBlock, codeHash, shipmentId);
    }
}
