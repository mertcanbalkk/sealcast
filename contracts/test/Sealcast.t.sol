// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, Vm} from "forge-std/Test.sol";
import {Sealcast} from "../src/Sealcast.sol";

contract SealcastTest is Test {
    Sealcast sc;
    address seller = address(0xA11CE);
    address buyer = address(0xB0B);

    function setUp() public {
        sc = new Sealcast();
        vm.roll(1000);
    }

    function _h(uint256 i) internal pure returns (bytes32) {
        return keccak256(abi.encode("chunk", i));
    }

    function _record(address who, uint256 id, uint256 n) internal {
        vm.startPrank(who);
        for (uint256 i; i < n; ++i) {
            vm.roll(block.number + 3); // ~1 s of Monad blocks
            sc.seal(id, i, _h(i + id * 100), 1000 + uint32(i));
        }
        sc.finish(id);
        vm.stopPrank();
    }

    function _packAndOpen() internal returns (bytes32 ship, uint256 packId, uint256 boxId) {
        vm.prank(seller);
        (packId, ship) = sc.start(999, true);
        _record(seller, packId, 3);
        vm.roll(block.number + 100);
        vm.prank(buyer);
        boxId = sc.startUnboxing(block.number - 1, ship);
        _record(buyer, boxId, 4);
    }

    // ---------------------------------------------------------------- recording

    function test_singleRecordingFlow() public {
        vm.prank(seller);
        (uint256 id, bytes32 ship) = sc.start(990, false);
        assertEq(id, 1);
        assertEq(ship, bytes32(0));

        _record(seller, id, 5);

        Sealcast.Recording memory r = sc.getRecording(id);
        assertTrue(r.finished);
        assertEq(r.sealCount, 5);
        assertEq(r.codeHash, blockhash(990));
        assertEq(r.startBlock, 1000);
        assertEq(r.head, _h(104));
        assertEq(r.totalBytes, 1000 + 1001 + 1002 + 1003 + 1004);
        assertEq(sc.recordingByFirstHash(_h(100)), id);
    }

    function test_sealEmitsEvent() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.expectEmit(true, true, false, true);
        emit Sealcast.Sealed(id, 0, _h(1), 77);
        vm.prank(seller);
        sc.seal(id, 0, _h(1), 77);
    }

    function test_codeMustBeRecent() public {
        vm.expectRevert(Sealcast.CodeTooOld.selector);
        sc.start(1000 - 257, false);

        vm.expectRevert(Sealcast.CodeFromFuture.selector);
        sc.start(1000, false);
    }

    function test_sealsMustBeInOrder() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.prank(seller);
        vm.expectRevert(abi.encodeWithSelector(Sealcast.WrongIndex.selector, 0, 1));
        sc.seal(id, 1, _h(1), 10);
    }

    function test_onlyOwnerCanSeal() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.prank(buyer);
        vm.expectRevert(Sealcast.NotOwner.selector);
        sc.seal(id, 0, _h(0), 10);
    }

    function test_noSealsAfterFinish() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        _record(seller, id, 2);
        vm.prank(seller);
        vm.expectRevert(Sealcast.AlreadyFinished.selector);
        sc.seal(id, 2, _h(2), 10);
    }

    function test_cannotFinishEmpty() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.prank(seller);
        vm.expectRevert(Sealcast.NoSeals.selector);
        sc.finish(id);
    }

    function test_emptySealRejected() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.startPrank(seller);
        vm.expectRevert(Sealcast.EmptySeal.selector);
        sc.seal(id, 0, _h(0), 0);
        vm.expectRevert(Sealcast.EmptySeal.selector);
        sc.seal(id, 0, bytes32(0), 10);
        vm.stopPrank();
    }

    function test_sameFirstChunkCannotBeReused() public {
        vm.prank(seller);
        (uint256 a,) = sc.start(999, false);
        vm.prank(seller);
        sc.seal(a, 0, _h(7), 10);

        vm.prank(buyer);
        (uint256 b,) = sc.start(999, false);
        vm.prank(buyer);
        vm.expectRevert(Sealcast.FirstHashUsed.selector);
        sc.seal(b, 0, _h(7), 10);
    }

    // ---------------------------------------------------------------- batch

    function test_batchAfterSingleSeals() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.startPrank(seller);
        sc.seal(id, 0, _h(0), 10);

        bytes32[] memory hs = new bytes32[](3);
        uint32[] memory ss = new uint32[](3);
        for (uint256 i; i < 3; ++i) {
            hs[i] = _h(i + 1);
            ss[i] = uint32(20 + i);
        }
        sc.sealBatch(id, 1, hs, ss);
        sc.seal(id, 4, _h(4), 30);
        vm.stopPrank();

        Sealcast.Recording memory r = sc.getRecording(id);
        assertEq(r.sealCount, 5);
        assertEq(r.head, _h(4));
        assertEq(r.totalBytes, 10 + 20 + 21 + 22 + 30);
    }

    function test_batchValidation() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        bytes32[] memory hs = new bytes32[](2);
        uint32[] memory ss = new uint32[](1);
        vm.startPrank(seller);
        vm.expectRevert(Sealcast.BadBatch.selector);
        sc.sealBatch(id, 0, hs, ss);

        bytes32[] memory big = new bytes32[](33);
        uint32[] memory bigS = new uint32[](33);
        vm.expectRevert(Sealcast.BadBatch.selector);
        sc.sealBatch(id, 0, big, bigS);

        hs = new bytes32[](1);
        hs[0] = _h(1);
        ss[0] = 5;
        vm.expectRevert(abi.encodeWithSelector(Sealcast.WrongIndex.selector, 0, 3));
        sc.sealBatch(id, 3, hs, ss);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- shipments

    function test_shipmentFullFlowAndSellerRecord() public {
        (bytes32 ship, uint256 packId, uint256 boxId) = _packAndOpen();

        vm.prank(buyer);
        sc.reportOutcome(ship, true);

        (
            Sealcast.Shipment memory s,
            Sealcast.Recording memory p,
            Sealcast.Recording memory b,
            Sealcast.SellerRecord memory rec
        ) = sc.getShipment(ship);
        assertEq(s.seller, seller);
        assertEq(s.packingId, packId);
        assertEq(s.unboxingId, boxId);
        assertEq(uint8(s.outcome), uint8(Sealcast.Outcome.Damaged));
        assertTrue(p.finished && b.finished);
        assertEq(rec.shipped, 1);
        assertEq(rec.damaged, 1);
        assertEq(rec.intact, 0);
    }

    function test_unboxingRules() public {
        vm.prank(seller);
        (uint256 packId, bytes32 ship) = sc.start(999, true);

        vm.prank(buyer);
        vm.expectRevert(Sealcast.ShipmentNotPacked.selector);
        sc.startUnboxing(999, ship);

        _record(seller, packId, 2);

        vm.prank(seller);
        vm.expectRevert(Sealcast.SellerCannotUnbox.selector);
        sc.startUnboxing(block.number - 1, ship);

        vm.prank(buyer);
        sc.startUnboxing(block.number - 1, ship);

        vm.prank(address(0xC0FFEE));
        vm.expectRevert(Sealcast.ShipmentAlreadyOpened.selector);
        sc.startUnboxing(block.number - 1, ship);

        vm.expectRevert(Sealcast.UnknownShipment.selector);
        sc.startUnboxing(block.number - 1, keccak256("nope"));
    }

    function test_outcomeRules() public {
        vm.prank(seller);
        (uint256 packId, bytes32 ship) = sc.start(999, true);
        _record(seller, packId, 2);
        vm.prank(buyer);
        uint256 boxId = sc.startUnboxing(block.number - 1, ship);

        // not finished yet
        vm.prank(buyer);
        vm.expectRevert(Sealcast.NotFinished.selector);
        sc.reportOutcome(ship, false);

        _record(buyer, boxId, 2);

        // only the buyer
        vm.prank(seller);
        vm.expectRevert(Sealcast.NotBuyer.selector);
        sc.reportOutcome(ship, false);

        vm.prank(buyer);
        sc.reportOutcome(ship, false);
        (, uint32 intact,) = (sc.sellers(seller));
        assertEq(intact, 0 + 1);

        // only once
        vm.prank(buyer);
        vm.expectRevert(Sealcast.AlreadyReported.selector);
        sc.reportOutcome(ship, true);
    }

    // ---------------------------------------------------------------- gas (for the pitch)

    function test_gas_singleSeal() public {
        vm.prank(seller);
        (uint256 id,) = sc.start(999, false);
        vm.startPrank(seller);
        sc.seal(id, 0, _h(0), 1000); // first seal writes the lookup slot
        uint256 g = gasleft();
        sc.seal(id, 1, _h(1), 1000);
        emit log_named_uint("gas per steady-state seal (execution only)", g - gasleft());
        vm.stopPrank();
    }
}
