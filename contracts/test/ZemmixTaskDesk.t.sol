// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ZemmixTaskDesk} from "../src/ZemmixTaskDesk.sol";
import {ZemmixFeeMath as M} from "../src/ZemmixFeeMath.sol";
import {
    ZemmixTestToken,
    ZemmixNoReturnToken,
    ZemmixFalseToken,
    ZemmixFeeToken,
    ZemmixBlockToken,
    ZemmixReentrantToken
} from "./ZemmixMocks.sol";

contract ZemmixTaskDeskTest is Test {
    ZemmixTaskDesk desk;
    ZemmixTestToken usd;
    address creator = address(0xC0FFEE);
    address customer = address(0xCAFE);
    address other = address(0xBEEF);
    address treasury = address(0x7EA5);
    bytes32 constant SPEC = keccak256("news summariser v1");
    bytes32 constant INPUT = keccak256("input");
    bytes32 constant RESULT = keccak256("result");
    uint128 constant PRICE = 2_500_000; // 2.5 units of a 6-decimal token

    event TaskSettled(
        uint256 indexed requestId,
        uint256 indexed listingId,
        address indexed creator,
        address customer,
        address token,
        uint256 gross,
        uint256 fee,
        uint256 net,
        uint8 outcome,
        bytes32 receipt
    );

    function setUp() public {
        vm.warp(1_800_000_000);
        desk = new ZemmixTaskDesk(treasury, 100);
        usd = new ZemmixTestToken("USD test", "USDT", 6);
        usd.mint(customer, 1_000e6);
        usd.mint(other, 1_000e6);
        vm.prank(customer);
        usd.approve(address(desk), type(uint256).max);
        vm.prank(other);
        usd.approve(address(desk), type(uint256).max);
    }

    function _init(address token) internal pure returns (ZemmixTaskDesk.ListingInit memory i) {
        i.token = token;
        i.price = PRICE;
        i.deliverWindow = 1 days;
        i.reviewWindow = 2 days;
        i.maxOpen = 5;
        i.specHash = SPEC;
    }

    function _list() internal returns (uint256 id) {
        vm.prank(creator);
        id = desk.createListing(_init(address(usd)));
    }

    function _pay(uint256 listingId) internal returns (uint256 id) {
        vm.prank(customer);
        id = desk.requestTask(listingId, INPUT, PRICE, 1);
    }

    function _delivered() internal returns (uint256 listingId, uint256 id) {
        listingId = _list();
        id = _pay(listingId);
        vm.prank(creator);
        desk.deliver(id, RESULT);
    }

    // ------------------------------------------------------------------ constructor

    function test_constructor_rejects_fee_over_cap() public {
        vm.expectRevert(ZemmixTaskDesk.BadFee.selector);
        new ZemmixTaskDesk(treasury, 501);
    }

    function test_constructor_rejects_fee_without_recipient() public {
        vm.expectRevert(ZemmixTaskDesk.BadFee.selector);
        new ZemmixTaskDesk(address(0), 1);
    }

    function test_constructor_zero_fee_without_recipient_is_fine() public {
        ZemmixTaskDesk d = new ZemmixTaskDesk(address(0), 0);
        assertEq(d.FEE_BPS(), 0);
    }

    // ------------------------------------------------------------------ listings

    function test_create_listing_stores_terms() public {
        uint256 id = _list();
        ZemmixTaskDesk.Listing memory l = desk.getListing(id);
        assertEq(l.creator, creator);
        assertEq(l.token, address(usd));
        assertEq(l.price, PRICE);
        assertEq(l.version, 1);
        assertEq(desk.listingsOf(creator).length, 1);
    }

    function test_create_listing_bits() public {
        ZemmixTaskDesk.ListingInit memory i = _init(address(0x1234)); // no code
        i.price = 0;
        i.deliverWindow = 1;
        i.reviewWindow = 15 days;
        i.maxOpen = 0;
        i.specHash = bytes32(0);
        uint256 bits = desk.checkListing(i);
        assertEq(
            bits,
            M.L_BAD_PRICE | M.L_BAD_DELIVER_WINDOW | M.L_BAD_REVIEW_WINDOW | M.L_BAD_MAX_OPEN | M.L_TOKEN_NO_CODE | M.L_EMPTY_SPEC
        );
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.BadListing.selector, bits));
        desk.createListing(i);
    }

    function test_price_ceiling() public {
        ZemmixTaskDesk.ListingInit memory i = _init(address(usd));
        i.price = uint128(M.MAX_PRICE) + 1;
        assertEq(desk.checkListing(i), M.L_BAD_PRICE);
    }

    function test_update_only_creator_and_bumps_version() public {
        uint256 id = _list();
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.BadListing.selector, M.L_NOT_CREATOR));
        desk.updateListing(id, PRICE * 2, 1 days, 2 days, 5, SPEC);
        vm.prank(creator);
        desk.updateListing(id, PRICE * 2, 1 days, 2 days, 5, SPEC);
        assertEq(desk.getListing(id).version, 2);
        assertEq(desk.getListing(id).price, PRICE * 2);
    }

    function test_update_unknown_listing() public {
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.BadListing.selector, M.L_UNKNOWN_LISTING));
        desk.updateListing(9, PRICE, 1 days, 2 days, 5, SPEC);
    }

    function test_paid_request_keeps_old_terms_after_update() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.prank(creator);
        desk.updateListing(lid, PRICE * 4, 10 minutes, 1 hours, 5, keccak256("v2"));
        ZemmixTaskDesk.Request memory r = desk.getRequest(rid);
        assertEq(r.amount, PRICE);
        assertEq(r.deliverBy, uint64(block.timestamp + 1 days));
        assertEq(r.reviewWindow, 2 days);
        assertEq(r.listingVersion, 1);
    }

    function test_pause_blocks_new_requests_only() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.BadListing.selector, M.L_NOT_CREATOR));
        desk.setPaused(lid, true);
        vm.prank(creator);
        desk.setPaused(lid, true);
        assertEq(desk.checkRequest(lid, other, INPUT, PRICE, 1), M.R_PAUSED);
        vm.prank(creator);
        desk.deliver(rid, RESULT); // the paid one still runs
        vm.prank(creator);
        desk.setPaused(lid, false);
        assertEq(desk.checkRequest(lid, other, INPUT, PRICE, 1), 0);
    }

    // ------------------------------------------------------------------ paying

    function test_request_escrows_exact_price() public {
        uint256 lid = _list();
        uint256 before = usd.balanceOf(customer);
        uint256 rid = _pay(lid);
        assertEq(usd.balanceOf(customer), before - PRICE);
        assertEq(usd.balanceOf(address(desk)), PRICE);
        assertEq(desk.escrowed(address(usd)), PRICE);
        ZemmixTaskDesk.Request memory r = desk.getRequest(rid);
        assertEq(uint8(r.status), uint8(ZemmixTaskDesk.Status.Paid));
        assertEq(r.creator, creator);
        assertEq(r.feeBps, 100);
        assertEq(desk.getListing(lid).open, 1);
        assertEq(desk.requestsOfCustomerCount(customer), 1);
        assertEq(desk.requestsOfListing(lid, 0, 10)[0], rid);
    }

    function test_request_refusal_bits() public {
        uint256 lid = _list();
        address poor = address(0x9009);
        assertEq(desk.checkRequest(lid, poor, INPUT, PRICE, 1), M.R_ALLOWANCE_LOW | M.R_BALANCE_LOW);
        assertEq(desk.checkRequest(lid, customer, bytes32(0), PRICE, 1), M.R_EMPTY_INPUT);
        assertEq(desk.checkRequest(lid, customer, INPUT, PRICE - 1, 1), M.R_PRICE_ABOVE_MAX);
        assertEq(desk.checkRequest(lid, customer, INPUT, PRICE, 2), M.R_VERSION_CHANGED);
        assertEq(desk.checkRequest(lid, creator, INPUT, PRICE, 1) & M.R_SELF_PURCHASE, M.R_SELF_PURCHASE);
        assertEq(desk.checkRequest(77, customer, INPUT, PRICE, 1), M.R_UNKNOWN_LISTING);
        assertEq(desk.checkRequest(lid, address(0), INPUT, PRICE, 1), M.R_ZERO_CUSTOMER);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.Refused.selector, M.R_PRICE_ABOVE_MAX));
        desk.requestTask(lid, INPUT, PRICE - 1, 1);
    }

    function test_listing_full() public {
        ZemmixTaskDesk.ListingInit memory i = _init(address(usd));
        i.maxOpen = 1;
        vm.prank(creator);
        uint256 lid = desk.createListing(i);
        _pay(lid);
        assertEq(desk.checkRequest(lid, other, INPUT, PRICE, 1), M.R_LISTING_FULL);
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.Refused.selector, M.R_LISTING_FULL));
        desk.requestTask(lid, INPUT, PRICE, 1);
    }

    function test_front_run_price_change_is_refused() public {
        uint256 lid = _list();
        vm.prank(creator);
        desk.updateListing(lid, PRICE * 10, 1 days, 2 days, 5, SPEC);
        vm.prank(customer);
        vm.expectRevert(
            abi.encodeWithSelector(ZemmixTaskDesk.Refused.selector, M.R_PRICE_ABOVE_MAX | M.R_VERSION_CHANGED)
        );
        desk.requestTask(lid, INPUT, PRICE, 1);
    }

    function test_fee_on_transfer_token_refused() public {
        ZemmixFeeToken fot = new ZemmixFeeToken();
        fot.mint(customer, 100e6);
        vm.prank(customer);
        fot.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(fot)));
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.FeeOnTransfer.selector, PRICE, PRICE - PRICE / 100));
        desk.requestTask(lid, INPUT, PRICE, 1);
    }

    function test_false_returning_token_refused() public {
        ZemmixFalseToken f = new ZemmixFalseToken();
        f.mint(customer, 100e6);
        vm.prank(customer);
        f.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(f)));
        vm.prank(customer);
        vm.expectRevert(ZemmixTaskDesk.TransferFailed.selector);
        desk.requestTask(lid, INPUT, PRICE, 1);
    }

    function test_no_return_token_full_cycle() public {
        ZemmixNoReturnToken t = new ZemmixNoReturnToken();
        t.mint(customer, 100e6);
        vm.prank(customer);
        t.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(t)));
        vm.prank(customer);
        uint256 rid = desk.requestTask(lid, INPUT, PRICE, 1);
        vm.prank(creator);
        desk.deliver(rid, RESULT);
        vm.prank(customer);
        desk.accept(rid);
        vm.prank(creator);
        desk.withdraw(address(t), creator);
        assertEq(t.balanceOf(creator), PRICE - PRICE / 100);
    }

    function test_reentrant_pay_is_stopped() public {
        ZemmixReentrantToken t = new ZemmixReentrantToken();
        t.mint(customer, 100e6);
        vm.prank(customer);
        t.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(t)));
        t.arm(desk, lid, 1);
        vm.prank(customer);
        desk.requestTask(lid, INPUT, PRICE, 1);
        assertTrue(t.attacked());
        assertEq(bytes4(t.lastError()), ZemmixTaskDesk.Reentrancy.selector);
        assertEq(desk.requestCount(), 1);
        assertEq(t.balanceOf(address(desk)), PRICE);
    }

    function test_reentrant_withdraw_is_stopped() public {
        ZemmixReentrantToken t = new ZemmixReentrantToken();
        t.mint(customer, 100e6);
        vm.prank(customer);
        t.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(t)));
        vm.prank(customer);
        uint256 rid = desk.requestTask(lid, INPUT, PRICE, 1);
        vm.prank(creator);
        desk.decline(rid, bytes32("busy"));
        t.arm(desk, lid, 2);
        vm.prank(customer);
        desk.withdraw(address(t), customer);
        assertEq(bytes4(t.lastError()), ZemmixTaskDesk.Reentrancy.selector);
        assertEq(t.balanceOf(customer), 100e6);
        assertEq(t.balanceOf(address(desk)), 0);
    }

    // ------------------------------------------------------------------ delivery and outcomes

    function test_deliver_rules() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_NOT_CREATOR));
        desk.deliver(rid, RESULT);
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_EMPTY_RESULT));
        desk.deliver(rid, bytes32(0));
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_TOO_LATE));
        desk.deliver(rid, RESULT);
    }

    function test_deliver_on_the_deadline_second_works() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.warp(block.timestamp + 1 days);
        vm.prank(creator);
        desk.deliver(rid, RESULT);
        assertEq(desk.getRequest(rid).reviewBy, uint64(block.timestamp + 2 days));
    }

    function test_accept_splits_fee_and_writes_receipt() public {
        (uint256 lid, uint256 rid) = _delivered();
        uint256 fee = (uint256(PRICE) * 100) / 10_000;
        bytes32 parties = keccak256(abi.encode(rid, lid, customer, creator, address(usd)));
        bytes32 expected = keccak256(abi.encode(parties, uint256(PRICE), fee, PRICE - fee, INPUT, RESULT, uint8(1)));
        vm.expectEmit(true, true, true, true);
        emit TaskSettled(rid, lid, creator, customer, address(usd), PRICE, fee, PRICE - fee, 1, expected);
        vm.prank(customer);
        desk.accept(rid);
        assertEq(desk.credit(address(usd), creator), PRICE - fee);
        assertEq(desk.credit(address(usd), treasury), fee);
        assertEq(desk.getRequest(rid).receipt, expected);
        assertEq(desk.escrowed(address(usd)), 0);
        assertEq(desk.credited(address(usd)), PRICE);
        assertEq(desk.getListing(lid).settled, 1);
        assertEq(desk.getListing(lid).open, 0);
    }

    function test_only_customer_accepts_or_rejects() public {
        (, uint256 rid) = _delivered();
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_NOT_CUSTOMER));
        desk.accept(rid);
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_NOT_CUSTOMER));
        desk.reject(rid, bytes32(0));
    }

    function test_cannot_accept_before_delivery() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.accept(rid);
    }

    function test_reject_inside_window_refunds_in_full() public {
        (uint256 lid, uint256 rid) = _delivered();
        uint256 before = usd.balanceOf(customer);
        vm.prank(customer);
        desk.reject(rid, bytes32("no sources"));
        assertEq(desk.credit(address(usd), customer), PRICE);
        assertEq(desk.credit(address(usd), treasury), 0);
        assertEq(desk.getListing(lid).rejected, 1);
        assertEq(desk.getListing(lid).refunded, 1);
        vm.prank(customer);
        desk.withdraw(address(usd), customer);
        assertEq(usd.balanceOf(customer), before + PRICE);
    }

    function test_reject_after_window_is_too_late_and_release_works() public {
        (, uint256 rid) = _delivered();
        vm.prank(other);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_TOO_EARLY));
        desk.release(rid);
        vm.warp(block.timestamp + 2 days + 1);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_TOO_LATE));
        desk.reject(rid, bytes32(0));
        vm.prank(other); // anyone
        desk.release(rid);
        assertEq(uint8(desk.getRequest(rid).status), uint8(ZemmixTaskDesk.Status.Released));
        assertEq(desk.credit(address(usd), creator), PRICE - PRICE / 100);
    }

    function test_customer_may_still_accept_after_window() public {
        (, uint256 rid) = _delivered();
        vm.warp(block.timestamp + 30 days);
        vm.prank(customer);
        desk.accept(rid);
        assertEq(uint8(desk.getRequest(rid).status), uint8(ZemmixTaskDesk.Status.Accepted));
    }

    function test_refund_late_only_after_deadline() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_TOO_EARLY));
        desk.refundLate(rid);
        vm.warp(block.timestamp + 1 days + 1);
        vm.prank(other);
        desk.refundLate(rid);
        assertEq(desk.credit(address(usd), customer), PRICE);
        assertEq(uint8(desk.getRequest(rid).status), uint8(ZemmixTaskDesk.Status.Refunded));
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.refundLate(rid);
    }

    function test_decline_refunds_and_only_before_delivery() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_NOT_CREATOR));
        desk.decline(rid, bytes32(0));
        vm.prank(creator);
        desk.decline(rid, bytes32("out of scope"));
        assertEq(desk.credit(address(usd), customer), PRICE);
        (, uint256 rid2) = _delivered();
        vm.prank(creator);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.decline(rid2, bytes32(0));
    }

    function test_no_double_settlement() public {
        (, uint256 rid) = _delivered();
        vm.prank(customer);
        desk.accept(rid);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.accept(rid);
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.reject(rid, bytes32(0));
        vm.warp(block.timestamp + 10 days);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_WRONG_STATUS));
        desk.release(rid);
    }

    function test_unknown_request_and_action() public {
        assertEq(desk.checkAction(42, customer, 3, bytes32(0)), M.A_UNKNOWN_REQUEST);
        assertEq(desk.checkAction(42, customer, 0, bytes32(0)), M.A_UNKNOWN_ACTION);
        assertEq(desk.checkAction(42, customer, 7, bytes32(0)), M.A_UNKNOWN_ACTION);
        vm.expectRevert(abi.encodeWithSelector(ZemmixTaskDesk.ActionRefused.selector, M.A_UNKNOWN_REQUEST));
        desk.accept(42);
    }

    // ------------------------------------------------------------------ withdrawals

    function test_withdraw_rules() public {
        vm.expectRevert(ZemmixTaskDesk.NothingToWithdraw.selector);
        desk.withdraw(address(usd), address(this));
        (, uint256 rid) = _delivered();
        vm.prank(customer);
        desk.accept(rid);
        vm.prank(creator);
        vm.expectRevert(ZemmixTaskDesk.ZeroAddress.selector);
        desk.withdraw(address(usd), address(0));
        vm.prank(creator);
        uint256 got = desk.withdraw(address(usd), other);
        assertEq(got, PRICE - PRICE / 100);
        assertEq(desk.credit(address(usd), creator), 0);
        vm.prank(treasury);
        desk.withdraw(address(usd), treasury);
        assertEq(usd.balanceOf(address(desk)), 0);
        assertEq(desk.credited(address(usd)), 0);
    }

    function test_blocked_creator_cannot_freeze_customer_refund() public {
        ZemmixBlockToken t = new ZemmixBlockToken();
        t.mint(customer, 100e6);
        t.mint(other, 100e6);
        vm.prank(customer);
        t.approve(address(desk), type(uint256).max);
        vm.prank(other);
        t.approve(address(desk), type(uint256).max);
        vm.prank(creator);
        uint256 lid = desk.createListing(_init(address(t)));
        vm.prank(customer);
        uint256 a = desk.requestTask(lid, INPUT, PRICE, 1);
        vm.prank(other);
        uint256 b = desk.requestTask(lid, INPUT, PRICE, 1);
        vm.prank(creator);
        desk.deliver(a, RESULT);
        vm.prank(customer);
        desk.accept(a);
        t.setBlocked(creator, true);
        vm.prank(creator);
        vm.expectRevert(ZemmixTaskDesk.TransferFailed.selector);
        desk.withdraw(address(t), creator);
        vm.warp(block.timestamp + 1 days + 1);
        desk.refundLate(b);
        vm.prank(other);
        desk.withdraw(address(t), other);
        assertEq(t.balanceOf(other), 100e6);
        // the blocked creator can still send its credit to another address it controls
        vm.prank(creator);
        desk.withdraw(address(t), address(0xF00D));
        assertEq(t.balanceOf(address(0xF00D)), PRICE - PRICE / 100);
    }

    function test_zero_fee_desk_pays_everything_to_creator() public {
        ZemmixTaskDesk d = new ZemmixTaskDesk(address(0), 0);
        vm.prank(customer);
        usd.approve(address(d), type(uint256).max);
        vm.prank(creator);
        uint256 lid = d.createListing(_init(address(usd)));
        vm.prank(customer);
        uint256 rid = d.requestTask(lid, INPUT, PRICE, 1);
        vm.prank(creator);
        d.deliver(rid, RESULT);
        vm.prank(customer);
        d.accept(rid);
        assertEq(d.credit(address(usd), creator), PRICE);
        assertEq(d.credit(address(usd), address(0)), 0);
    }

    function test_quote_and_pagination() public {
        uint256 lid = _list();
        (uint256 g, uint256 f, uint256 n) = desk.quote(lid);
        assertEq(g, PRICE);
        assertEq(f + n, g);
        for (uint256 i = 0; i < 3; i++) {
            _pay(lid);
        }
        assertEq(desk.requestsOfCustomer(customer, 1, 10).length, 2);
        assertEq(desk.requestsOfCustomer(customer, 5, 10).length, 0);
        assertEq(desk.requestsOfCustomer(customer, 0, type(uint256).max).length, 3);
    }

    function test_checkAction_matches_reverts() public {
        uint256 lid = _list();
        uint256 rid = _pay(lid);
        for (uint8 a = 1; a <= 6; a++) {
            for (uint256 who = 0; who < 3; who++) {
                address actor = who == 0 ? creator : who == 1 ? customer : other;
                uint256 bits = desk.checkAction(rid, actor, a, RESULT);
                uint256 snap = vm.snapshotState();
                vm.prank(actor);
                bool ok;
                if (a == 1) (ok,) = address(desk).call(abi.encodeCall(desk.deliver, (rid, RESULT)));
                else if (a == 2) (ok,) = address(desk).call(abi.encodeCall(desk.decline, (rid, bytes32(0))));
                else if (a == 3) (ok,) = address(desk).call(abi.encodeCall(desk.accept, (rid)));
                else if (a == 4) (ok,) = address(desk).call(abi.encodeCall(desk.reject, (rid, bytes32(0))));
                else if (a == 5) (ok,) = address(desk).call(abi.encodeCall(desk.release, (rid)));
                else (ok,) = address(desk).call(abi.encodeCall(desk.refundLate, (rid)));
                assertEq(ok, bits == 0);
                vm.revertToState(snap);
            }
        }
    }

    // ------------------------------------------------------------------ fuzz

    function testFuzz_split_is_exact(uint256 gross, uint16 bps) public pure {
        gross = bound(gross, 0, M.MAX_PRICE);
        bps = uint16(bound(bps, 0, M.MAX_FEE_BPS));
        (uint256 fee, uint256 net) = M.split(gross, bps);
        assertEq(fee + net, gross);
        assertLe(fee * 10_000, gross * 500);
    }

    function testFuzz_full_cycle_conserves_tokens(uint128 price, uint32 deliverWindow, uint32 reviewWindow, uint8 path) public {
        price = uint128(bound(price, 1, 500e6));
        deliverWindow = uint32(bound(deliverWindow, M.MIN_DELIVER_WINDOW, M.MAX_DELIVER_WINDOW));
        reviewWindow = uint32(bound(reviewWindow, M.MIN_REVIEW_WINDOW, M.MAX_REVIEW_WINDOW));
        ZemmixTaskDesk.ListingInit memory i = _init(address(usd));
        i.price = price;
        i.deliverWindow = deliverWindow;
        i.reviewWindow = reviewWindow;
        vm.prank(creator);
        uint256 lid = desk.createListing(i);
        vm.prank(customer);
        uint256 rid = desk.requestTask(lid, INPUT, price, 1);
        path = uint8(bound(path, 0, 4));
        if (path == 0) {
            vm.warp(block.timestamp + deliverWindow + 1);
            desk.refundLate(rid);
        } else if (path == 1) {
            vm.prank(creator);
            desk.decline(rid, bytes32(0));
        } else {
            vm.prank(creator);
            desk.deliver(rid, RESULT);
            if (path == 2) {
                vm.prank(customer);
                desk.accept(rid);
            } else if (path == 3) {
                vm.prank(customer);
                desk.reject(rid, bytes32(0));
            } else {
                vm.warp(block.timestamp + reviewWindow + 1);
                desk.release(rid);
            }
        }
        uint256 c = desk.credit(address(usd), customer) + desk.credit(address(usd), creator) + desk.credit(address(usd), treasury);
        assertEq(c, price);
        assertEq(desk.escrowed(address(usd)), 0);
        assertEq(usd.balanceOf(address(desk)), desk.credited(address(usd)));
    }
}
