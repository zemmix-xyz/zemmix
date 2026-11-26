// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ZemmixTaskDesk} from "../src/ZemmixTaskDesk.sol";

interface IZemmixForkERC20 {
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
    function decimals() external view returns (uint8);
    function symbol() external view returns (string memory);
}

interface IZemmixWeth {
    function deposit() external payable;
    function approve(address, uint256) external returns (bool);
}

interface IZemmixRouter02 {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata p) external payable returns (uint256);
}

/// @notice Runs against a fork of Robinhood Chain (chain 4663) with the real USDG:
/// forge test --match-contract Fork --fork-url <relay> --evm-version cancun
contract ZemmixForkTest is Test {
    address constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address constant WETH = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address constant ROUTER = 0xCaf681a66D020601342297493863E78C959E5cb2;
    ZemmixTaskDesk desk;
    address creator = address(0xC0FFEE);
    address customer = address(0xCAFE);
    address treasury = address(0x7EA5);

    function setUp() public {
        if (block.chainid != 4663) return;
        desk = new ZemmixTaskDesk(treasury, 100);
        vm.deal(customer, 2 ether);
        vm.startPrank(customer);
        IZemmixWeth(WETH).deposit{value: 1 ether}();
        IZemmixWeth(WETH).approve(ROUTER, 1 ether);
        uint24[3] memory fees = [uint24(100), 500, 3000];
        for (uint256 i = 0; i < 3; i++) {
            try IZemmixRouter02(ROUTER).exactInputSingle(
                IZemmixRouter02.ExactInputSingleParams(WETH, USDG, fees[i], customer, 0.2 ether, 1, 0)
            ) {
                break;
            } catch {}
        }
        IZemmixForkERC20(USDG).approve(address(desk), type(uint256).max);
        vm.stopPrank();
    }

    function _listing(uint128 price) internal returns (uint256) {
        ZemmixTaskDesk.ListingInit memory i;
        i.token = USDG;
        i.price = price;
        i.deliverWindow = 1 days;
        i.reviewWindow = 2 days;
        i.maxOpen = 10;
        i.specHash = keccak256("news summariser");
        vm.prank(creator);
        return desk.createListing(i);
    }

    function test_fork_usdg_is_six_decimals() public view {
        if (block.chainid != 4663) return;
        assertEq(IZemmixForkERC20(USDG).decimals(), 6);
        assertGt(IZemmixForkERC20(USDG).balanceOf(customer), 1e6);
    }

    function test_fork_pay_deliver_accept_withdraw_with_real_usdg() public {
        if (block.chainid != 4663) return;
        uint256 lid = _listing(2_500_000);
        uint256 before = IZemmixForkERC20(USDG).balanceOf(customer);
        assertEq(desk.checkRequest(lid, customer, keccak256("in"), 2_500_000, 1), 0);
        vm.prank(customer);
        uint256 rid = desk.requestTask(lid, keccak256("in"), 2_500_000, 1);
        assertEq(IZemmixForkERC20(USDG).balanceOf(customer), before - 2_500_000);
        vm.prank(creator);
        desk.deliver(rid, keccak256("out"));
        vm.prank(customer);
        desk.accept(rid);
        vm.prank(creator);
        desk.withdraw(USDG, creator);
        assertEq(IZemmixForkERC20(USDG).balanceOf(creator), 2_475_000);
        vm.prank(treasury);
        desk.withdraw(USDG, treasury);
        assertEq(IZemmixForkERC20(USDG).balanceOf(address(desk)), 0);
    }

    function test_fork_late_refund_with_real_usdg() public {
        if (block.chainid != 4663) return;
        uint256 lid = _listing(1_000_000);
        uint256 before = IZemmixForkERC20(USDG).balanceOf(customer);
        vm.prank(customer);
        uint256 rid = desk.requestTask(lid, keccak256("in"), 1_000_000, 1);
        vm.warp(block.timestamp + 1 days + 1);
        desk.refundLate(rid);
        vm.prank(customer);
        desk.withdraw(USDG, customer);
        assertEq(IZemmixForkERC20(USDG).balanceOf(customer), before);
    }
}
