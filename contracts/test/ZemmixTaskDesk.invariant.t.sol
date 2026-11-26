// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ZemmixTaskDesk} from "../src/ZemmixTaskDesk.sol";
import {ZemmixTestToken} from "./ZemmixMocks.sol";

/// @notice Random creators, customers and strangers list, pay, deliver, decline, accept, reject, release, refund and withdraw.
contract ZemmixDeskActor is Test {
    ZemmixTaskDesk public desk;
    ZemmixTestToken public usd;
    address public treasury = address(0x7EA5);
    address[3] public creators = [address(0xC1), address(0xC2), address(0xC3)];
    address[3] public customers = [address(0xA1), address(0xA2), address(0xA3)];
    uint256[] public listings;
    uint256 public strangerWins;
    uint256 public totalMinted;

    constructor() {
        vm.warp(1_800_000_000);
        desk = new ZemmixTaskDesk(treasury, 250);
        usd = new ZemmixTestToken("U", "U", 6);
        for (uint256 i = 0; i < 3; i++) {
            usd.mint(customers[i], 1e15);
            totalMinted += 1e15;
            vm.prank(customers[i]);
            usd.approve(address(desk), type(uint256).max);
        }
    }

    function list(uint256 who, uint128 price, uint32 dw, uint32 rw) external {
        ZemmixTaskDesk.ListingInit memory i;
        i.token = address(usd);
        i.price = uint128(bound(price, 1, 1e9));
        i.deliverWindow = uint32(bound(dw, 5 minutes, 3 days));
        i.reviewWindow = uint32(bound(rw, 1 hours, 3 days));
        i.maxOpen = 4;
        i.specHash = keccak256(abi.encode(who, price));
        vm.prank(creators[who % 3]);
        listings.push(desk.createListing(i));
    }

    function pay(uint256 who, uint256 l) external {
        if (listings.length == 0) return;
        uint256 lid = listings[l % listings.length];
        ZemmixTaskDesk.Listing memory li = desk.getListing(lid);
        vm.prank(customers[who % 3]);
        try desk.requestTask(lid, keccak256(abi.encode(who, l)), li.price, li.version) {} catch {}
    }

    function act(uint256 who, uint256 rid, uint8 a) external {
        uint256 n = desk.requestCount();
        if (n == 0) return;
        rid = 1 + (rid % n);
        ZemmixTaskDesk.Request memory r = desk.getRequest(rid);
        a = uint8(bound(a, 1, 6));
        uint256 w = who % 3;
        address actor = w == 0 ? r.creator : w == 1 ? r.customer : address(0x5745);
        vm.prank(actor);
        bool ok;
        if (a == 1) (ok,) = address(desk).call(abi.encodeCall(desk.deliver, (rid, keccak256(abi.encode(rid)))));
        else if (a == 2) (ok,) = address(desk).call(abi.encodeCall(desk.decline, (rid, bytes32(0))));
        else if (a == 3) (ok,) = address(desk).call(abi.encodeCall(desk.accept, (rid)));
        else if (a == 4) (ok,) = address(desk).call(abi.encodeCall(desk.reject, (rid, bytes32(0))));
        else if (a == 5) (ok,) = address(desk).call(abi.encodeCall(desk.release, (rid)));
        else (ok,) = address(desk).call(abi.encodeCall(desk.refundLate, (rid)));
        // A stranger may only trigger the clock-based outcomes.
        if (ok && w == 2 && a != 5 && a != 6) strangerWins++;
    }

    function warp(uint32 s) external {
        vm.warp(block.timestamp + bound(s, 1, 4 days));
    }

    function withdraw(uint256 who) external {
        address[7] memory all = [creators[0], creators[1], creators[2], customers[0], customers[1], customers[2], treasury];
        address a = all[who % 7];
        if (desk.credit(address(usd), a) == 0) return;
        vm.prank(a);
        desk.withdraw(address(usd), a);
    }

    function sumCredits() external view returns (uint256 s) {
        for (uint256 i = 0; i < 3; i++) {
            s += desk.credit(address(usd), creators[i]) + desk.credit(address(usd), customers[i]);
        }
        s += desk.credit(address(usd), treasury);
    }

    function sumHeld() external view returns (uint256 s) {
        for (uint256 i = 0; i < 3; i++) {
            s += usd.balanceOf(creators[i]) + usd.balanceOf(customers[i]);
        }
        s += usd.balanceOf(treasury) + usd.balanceOf(address(desk));
    }

    function openCount() external view returns (uint256 open, uint256 counted) {
        for (uint256 i = 1; i <= desk.requestCount(); i++) {
            ZemmixTaskDesk.Status s = desk.getRequest(i).status;
            if (s == ZemmixTaskDesk.Status.Paid || s == ZemmixTaskDesk.Status.Delivered) open++;
        }
        for (uint256 j = 0; j < listings.length; j++) {
            counted += desk.getListing(listings[j]).open;
        }
    }

    function escrowFromRequests() external view returns (uint256 s) {
        for (uint256 i = 1; i <= desk.requestCount(); i++) {
            ZemmixTaskDesk.Request memory r = desk.getRequest(i);
            if (r.status == ZemmixTaskDesk.Status.Paid || r.status == ZemmixTaskDesk.Status.Delivered) s += r.amount;
        }
    }
}

contract ZemmixTaskDeskInvariantTest is Test {
    ZemmixDeskActor actor;

    function setUp() public {
        actor = new ZemmixDeskActor();
        targetContract(address(actor));
    }

    /// The desk holds exactly what is escrowed plus what is credited and not yet withdrawn.
    function invariant_balance_matches_books() public view {
        ZemmixTaskDesk d = actor.desk();
        address t = address(actor.usd());
        assertEq(actor.usd().balanceOf(address(d)), d.escrowed(t) + d.credited(t));
    }

    function invariant_credits_add_up() public view {
        ZemmixTaskDesk d = actor.desk();
        assertEq(actor.sumCredits(), d.credited(address(actor.usd())));
    }

    function invariant_escrow_equals_open_requests() public view {
        ZemmixTaskDesk d = actor.desk();
        assertEq(actor.escrowFromRequests(), d.escrowed(address(actor.usd())));
        (uint256 open, uint256 counted) = actor.openCount();
        assertEq(open, counted);
    }

    function invariant_no_token_created_or_lost() public view {
        assertEq(actor.sumHeld(), actor.totalMinted());
    }

    function invariant_strangers_only_move_the_clock() public view {
        assertEq(actor.strangerWins(), 0);
    }
}
