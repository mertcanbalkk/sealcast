// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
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
        assertEq(sc.recordingByFirstHash(_h(100)), id);

        Sealcast.Seal[] memory s = sc.getSeals(id);
        assertEq(s.length, 5);
        assertEq(s[4].size, 1004);
        assertGt(s[4].blockNumber, s[0].blockNumber);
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

    function test_shipmentPackingThenUnboxing() public {
        vm.prank(seller);
        (uint256 packId, bytes32 ship) = sc.start(999, true);
        assertTrue(ship != bytes32(0));

        // buyer cannot open before seller finished packing
        vm.prank(buyer);
        vm.expectRevert(Sealcast.ShipmentNotPacked.selector);
        sc.startUnboxing(999, ship);

        _record(seller, packId, 3);

        vm.roll(block.number + 100);
        vm.prank(buyer);
        uint256 boxId = sc.startUnboxing(block.number - 1, ship);
        _record(buyer, boxId, 4);

        (uint256 p, uint256 u) = sc.shipments(ship);
        assertEq(p, packId);
        assertEq(u, boxId);

        // a parcel can only be opened once
        vm.prank(address(0xC0FFEE));
        vm.expectRevert(Sealcast.ShipmentAlreadyOpened.selector);
        sc.startUnboxing(block.number - 1, ship);
    }

    function test_unknownShipment() public {
        vm.expectRevert(Sealcast.UnknownShipment.selector);
        sc.startUnboxing(999, keccak256("nope"));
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
}
