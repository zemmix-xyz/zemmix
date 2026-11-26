// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ZemmixTaskDesk} from "../src/ZemmixTaskDesk.sol";

/// @notice Plain ERC-20 for tests (also deployed on anvil by the E2E as a stand-in token when needed).
contract ZemmixTestToken {
    string public name;
    string public symbol;
    uint8 public immutable decimals;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    constructor(string memory n, string memory s, uint8 d) {
        name = n;
        symbol = s;
        decimals = d;
    }

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
        totalSupply += v;
    }

    function approve(address s, uint256 v) public virtual returns (bool) {
        allowance[msg.sender][s] = v;
        return true;
    }

    function transfer(address to, uint256 v) public virtual returns (bool) {
        _move(msg.sender, to, v);
        return true;
    }

    function transferFrom(address f, address to, uint256 v) public virtual returns (bool) {
        uint256 a = allowance[f][msg.sender];
        require(a >= v, "allowance");
        if (a != type(uint256).max) allowance[f][msg.sender] = a - v;
        _move(f, to, v);
        return true;
    }

    function _move(address f, address to, uint256 v) internal virtual {
        require(balanceOf[f] >= v, "balance");
        balanceOf[f] -= v;
        balanceOf[to] += v;
    }
}

/// @notice USDT-style: no return values.
contract ZemmixNoReturnToken {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 v) external {
        balanceOf[to] += v;
    }

    function approve(address s, uint256 v) external {
        allowance[msg.sender][s] = v;
    }

    function transfer(address to, uint256 v) external {
        require(balanceOf[msg.sender] >= v, "balance");
        balanceOf[msg.sender] -= v;
        balanceOf[to] += v;
    }

    function transferFrom(address f, address to, uint256 v) external {
        require(allowance[f][msg.sender] >= v && balanceOf[f] >= v, "nope");
        allowance[f][msg.sender] -= v;
        balanceOf[f] -= v;
        balanceOf[to] += v;
    }
}

/// @notice Returns false instead of reverting.
contract ZemmixFalseToken is ZemmixTestToken("False", "FALSE", 6) {
    function transferFrom(address, address, uint256) public pure override returns (bool) {
        return false;
    }

    function transfer(address, uint256) public pure override returns (bool) {
        return false;
    }
}

/// @notice Takes 1 % on every move.
contract ZemmixFeeToken is ZemmixTestToken("Fee", "FEE", 6) {
    function _move(address f, address to, uint256 v) internal override {
        require(balanceOf[f] >= v, "balance");
        uint256 fee = v / 100;
        balanceOf[f] -= v;
        balanceOf[to] += v - fee;
        balanceOf[address(0xdead)] += fee;
    }
}

/// @notice Blocks transfers to one address (USDC-style blocklist).
contract ZemmixBlockToken is ZemmixTestToken("Block", "BLK", 6) {
    mapping(address => bool) public blocked;

    function setBlocked(address a, bool b) external {
        blocked[a] = b;
    }

    function _move(address f, address to, uint256 v) internal override {
        require(!blocked[to] && !blocked[f], "blocked");
        super._move(f, to, v);
    }
}

/// @notice Calls back into the desk during transfer / transferFrom (pay again, withdraw again).
contract ZemmixReentrantToken is ZemmixTestToken("Re", "RE", 6) {
    ZemmixTaskDesk public desk;
    uint256 public listingId;
    uint8 public mode; // 1 requestTask again, 2 withdraw again
    bool public attacked;
    bytes public lastError;

    function arm(ZemmixTaskDesk d, uint256 id, uint8 m) external {
        desk = d;
        listingId = id;
        mode = m;
        attacked = false;
    }

    function _attack() internal {
        if (address(desk) == address(0) || attacked) return;
        attacked = true;
        if (mode == 1) {
            try desk.requestTask(listingId, keccak256("again"), type(uint128).max, 1) {}
            catch (bytes memory e) {
                lastError = e;
            }
        } else if (mode == 2) {
            try desk.withdraw(address(this), address(this)) {}
            catch (bytes memory e) {
                lastError = e;
            }
        }
    }

    function transferFrom(address f, address t, uint256 v) public override returns (bool) {
        _attack();
        return super.transferFrom(f, t, v);
    }

    function transfer(address t, uint256 v) public override returns (bool) {
        _attack();
        return super.transfer(t, v);
    }
}
