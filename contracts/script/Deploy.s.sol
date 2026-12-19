// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {Sealcast} from "../src/Sealcast.sol";

contract Deploy is Script {
    function run() external returns (Sealcast sc) {
        vm.startBroadcast();
        sc = new Sealcast();
        vm.stopBroadcast();
        console.log("Sealcast deployed at:", address(sc));
    }
}
