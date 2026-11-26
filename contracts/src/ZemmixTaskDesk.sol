// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ZemmixFeeMath as M} from "./ZemmixFeeMath.sol";

interface IZemmixERC20 {
    function balanceOf(address) external view returns (uint256);
    function allowance(address, address) external view returns (uint256);
}

/// @title ZemmixTaskDesk
/// @notice Pay-per-task storefront for AI agent services. A creator lists one task (what the agent does, the price per task
/// in one ERC-20 such as a stablecoin, a delivery window and a review window). A customer pays for one task: the exact price
/// is escrowed for that request only. The creator delivers a result hash before the delivery deadline; the customer accepts
/// it (payment released) or rejects it inside the review window (payment refunded). When nobody acts the clock decides:
/// no delivery in time -> anyone can trigger the refund; review window over -> anyone can trigger the release.
///
/// Money rules:
/// - Each request escrows exactly its price (measured; fee-on-transfer tokens are refused). Escrow is per request, never
///   pooled across requests, and leaves only through the outcomes above.
/// - Settled amounts become credits that their owner withdraws (pull payments): a token that blocks one address can never
///   freeze anybody else's refund or payout.
/// - Platform fee: FEE_BPS, fixed at deployment, at most 5 %, taken only from released payments, never from refunds.
///   Rounded down, so fee + net == gross.
/// - No admin, no pause over other people's requests, no upgrade, not payable. Native ETH is not supported.
/// - Every refusal has a view (checkListing / checkRequest / checkAction) that returns reason bits before anyone signs.
contract ZemmixTaskDesk {
    // =========================================================================================================
    // Types
    // =========================================================================================================

    enum Status {
        None,
        Paid,
        Delivered,
        Accepted,
        Released,
        Declined,
        Rejected,
        Refunded
    }

    enum Action {
        None,
        Deliver,
        Decline,
        Accept,
        Reject,
        Release,
        RefundLate
    }

    /// @dev Receipt outcomes carried in events and in the receipt id.
    uint8 internal constant OUTCOME_ACCEPTED = 1;
    uint8 internal constant OUTCOME_RELEASED = 2;
    uint8 internal constant OUTCOME_DECLINED = 3;
    uint8 internal constant OUTCOME_REJECTED = 4;
    uint8 internal constant OUTCOME_LATE = 5;

    struct Listing {
        address creator;
        uint32 deliverWindow;
        uint32 reviewWindow;
        uint16 maxOpen;
        uint16 open;
        bool paused;
        address token;
        uint32 version;
        uint64 createdAt;
        uint128 price;
        bytes32 specHash;
        uint32 paid;
        uint32 settled;
        uint32 refunded;
        uint32 rejected;
    }

    struct ListingInit {
        address token;
        uint128 price;
        uint32 deliverWindow;
        uint32 reviewWindow;
        uint16 maxOpen;
        bytes32 specHash;
    }

    struct Request {
        uint64 listingId;
        uint64 paidAt;
        uint64 deliverBy;
        uint64 reviewBy;
        address customer;
        uint64 closedAt;
        uint32 listingVersion;
        Status status;
        address creator;
        uint32 reviewWindow;
        uint16 feeBps;
        address token;
        uint128 amount;
        bytes32 inputHash;
        bytes32 resultHash;
        bytes32 receipt;
    }

    // =========================================================================================================
    // Storage
    // =========================================================================================================

    /// @notice Platform fee in basis points, fixed at deployment (<= 500).
    uint16 public immutable FEE_BPS;
    /// @notice Address credited with the platform fee, fixed at deployment.
    address public immutable FEE_RECIPIENT;

    uint64 public listingCount;
    uint64 public requestCount;

    mapping(uint256 => Listing) internal _listings;
    mapping(uint256 => Request) internal _requests;
    mapping(address => uint256[]) internal _listingsOf;
    mapping(address => uint256[]) internal _requestsOfCustomer;
    mapping(uint256 => uint256[]) internal _requestsOfListing;

    /// @notice Withdrawable credit per token and account (payouts, fees, refunds).
    mapping(address => mapping(address => uint256)) public credit;
    /// @notice Escrowed (open requests) per token.
    mapping(address => uint256) public escrowed;
    /// @notice Credited but not yet withdrawn, per token.
    mapping(address => uint256) public credited;

    uint256 private _lock = 1;

    // =========================================================================================================
    // Events (the dashboard and the receipts are built from these)
    // =========================================================================================================

    event ListingCreated(
        uint256 indexed listingId,
        address indexed creator,
        address indexed token,
        uint128 price,
        uint32 deliverWindow,
        uint32 reviewWindow,
        uint16 maxOpen,
        bytes32 specHash
    );
    event ListingUpdated(
        uint256 indexed listingId,
        uint32 version,
        uint128 price,
        uint32 deliverWindow,
        uint32 reviewWindow,
        uint16 maxOpen,
        bytes32 specHash
    );
    event ListingPaused(uint256 indexed listingId, bool paused);
    event TaskPaid(
        uint256 indexed requestId,
        uint256 indexed listingId,
        address indexed customer,
        address creator,
        address token,
        uint128 amount,
        uint16 feeBps,
        uint32 listingVersion,
        bytes32 inputHash,
        uint64 deliverBy
    );
    event TaskDelivered(uint256 indexed requestId, uint256 indexed listingId, bytes32 resultHash, uint64 reviewBy);
    /// @notice Payment released to the creator (outcome 1 accepted by the customer, 2 released after the review window).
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
    /// @notice Payment returned to the customer (outcome 3 declined, 4 rejected, 5 not delivered in time).
    event TaskRefunded(
        uint256 indexed requestId,
        uint256 indexed listingId,
        address indexed customer,
        address creator,
        address token,
        uint256 amount,
        uint8 outcome,
        bytes32 note,
        bytes32 receipt
    );
    event Withdrawn(address indexed account, address indexed token, address to, uint256 amount);

    // =========================================================================================================
    // Errors
    // =========================================================================================================

    error BadFee();
    error BadListing(uint256 bits);
    error Refused(uint256 bits);
    error ActionRefused(uint256 bits);
    error FeeOnTransfer(uint256 expected, uint256 received);
    error TransferFailed();
    error NothingToWithdraw();
    error ZeroAddress();
    error Reentrancy();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    /// @param feeRecipient credited with the platform fee (may be zero only when feeBps is zero)
    /// @param feeBps platform fee in basis points, at most 500
    constructor(address feeRecipient, uint16 feeBps) {
        if (feeBps > M.MAX_FEE_BPS) revert BadFee();
        if (feeBps > 0 && feeRecipient == address(0)) revert BadFee();
        FEE_BPS = feeBps;
        FEE_RECIPIENT = feeRecipient;
    }

    // =========================================================================================================
    // Listings (creator)
    // =========================================================================================================

    /// @notice List one task. The token cannot change later (open requests would mix currencies).
    function createListing(ListingInit calldata init) external returns (uint256 listingId) {
        uint256 bits = M.listingBits(
            init.price, init.deliverWindow, init.reviewWindow, init.maxOpen, init.token.code.length > 0, init.specHash
        );
        if (bits != 0) revert BadListing(bits);
        listingId = ++listingCount;
        Listing storage l = _listings[listingId];
        l.creator = msg.sender;
        l.token = init.token;
        l.price = init.price;
        l.deliverWindow = init.deliverWindow;
        l.reviewWindow = init.reviewWindow;
        l.maxOpen = init.maxOpen;
        l.specHash = init.specHash;
        l.version = 1;
        l.createdAt = uint64(block.timestamp);
        _listingsOf[msg.sender].push(listingId);
        emit ListingCreated(
            listingId, msg.sender, init.token, init.price, init.deliverWindow, init.reviewWindow, init.maxOpen, init.specHash
        );
    }

    /// @notice Change price, windows, capacity or the task spec. Requests already paid keep the terms they paid for; new
    /// requests must name the new version (checkRequest bit VERSION_CHANGED protects customers from a last-second change).
    function updateListing(
        uint256 listingId,
        uint128 price,
        uint32 deliverWindow,
        uint32 reviewWindow,
        uint16 maxOpen,
        bytes32 specHash
    ) external {
        Listing storage l = _listings[listingId];
        uint256 bits = checkListingUpdate(listingId, msg.sender, price, deliverWindow, reviewWindow, maxOpen, specHash);
        if (bits != 0) revert BadListing(bits);
        l.price = price;
        l.deliverWindow = deliverWindow;
        l.reviewWindow = reviewWindow;
        l.maxOpen = maxOpen;
        l.specHash = specHash;
        l.version += 1;
        emit ListingUpdated(listingId, l.version, price, deliverWindow, reviewWindow, maxOpen, specHash);
    }

    /// @notice Stop or resume new requests. Paid requests are not affected (they still need delivery or refund).
    function setPaused(uint256 listingId, bool paused) external {
        Listing storage l = _listings[listingId];
        if (l.creator == address(0)) revert BadListing(M.L_UNKNOWN_LISTING);
        if (l.creator != msg.sender) revert BadListing(M.L_NOT_CREATOR);
        l.paused = paused;
        emit ListingPaused(listingId, paused);
    }

    // =========================================================================================================
    // Requests (customer pays, creator delivers, customer accepts or rejects; the clock settles the rest)
    // =========================================================================================================

    /// @notice Pay for one task. The listing's current price is pulled from the caller and escrowed for this request.
    /// @param maxAmount the most the customer agreed to pay (guards against a price raised in the same block)
    /// @param expectedVersion the listing version the customer read
    /// @param inputHash keccak256 of the task input (kept off chain; the creator's agent fetches it by this hash)
    function requestTask(uint256 listingId, bytes32 inputHash, uint128 maxAmount, uint32 expectedVersion)
        external
        nonReentrant
        returns (uint256 requestId)
    {
        uint256 bits = checkRequest(listingId, msg.sender, inputHash, maxAmount, expectedVersion);
        if (bits != 0) revert Refused(bits);
        // Effects first; the pull below is the only external call, and it is measured.
        requestId = _open(listingId, inputHash);
        Request storage r = _requests[requestId];
        uint256 before = IZemmixERC20(r.token).balanceOf(address(this));
        _safeTransferFrom(r.token, msg.sender, address(this), r.amount);
        uint256 received = IZemmixERC20(r.token).balanceOf(address(this)) - before;
        if (received != r.amount) revert FeeOnTransfer(r.amount, received);
        _emitPaid(requestId);
    }

    function _open(uint256 listingId, bytes32 inputHash) internal returns (uint256 requestId) {
        Listing storage l = _listings[listingId];
        requestId = ++requestCount;
        Request storage r = _requests[requestId];
        r.listingId = uint64(listingId);
        r.customer = msg.sender;
        r.creator = l.creator;
        r.token = l.token;
        r.amount = l.price;
        r.feeBps = FEE_BPS;
        r.listingVersion = l.version;
        r.reviewWindow = l.reviewWindow;
        r.inputHash = inputHash;
        r.paidAt = uint64(block.timestamp);
        r.deliverBy = uint64(block.timestamp) + l.deliverWindow;
        r.status = Status.Paid;
        l.open += 1;
        l.paid += 1;
        escrowed[l.token] += l.price;
        _requestsOfCustomer[msg.sender].push(requestId);
        _requestsOfListing[listingId].push(requestId);
    }

    function _emitPaid(uint256 requestId) internal {
        Request storage r = _requests[requestId];
        emit TaskPaid(
            requestId,
            r.listingId,
            r.customer,
            r.creator,
            r.token,
            r.amount,
            r.feeBps,
            r.listingVersion,
            r.inputHash,
            r.deliverBy
        );
    }

    /// @notice Creator: deliver the result (its hash) before the delivery deadline. Starts the review window.
    function deliver(uint256 requestId, bytes32 resultHash) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.Deliver, resultHash);
        if (bits != 0) revert ActionRefused(bits);
        Request storage r = _requests[requestId];
        r.status = Status.Delivered;
        r.resultHash = resultHash;
        r.reviewBy = uint64(block.timestamp) + r.reviewWindow;
        emit TaskDelivered(requestId, r.listingId, resultHash, r.reviewBy);
    }

    /// @notice Creator: decline a paid request before delivering. The customer is refunded in full.
    function decline(uint256 requestId, bytes32 note) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.Decline, bytes32(0));
        if (bits != 0) revert ActionRefused(bits);
        _refund(requestId, Status.Declined, OUTCOME_DECLINED, note);
    }

    /// @notice Customer: accept the delivered result. The payment is released to the creator (minus the platform fee).
    function accept(uint256 requestId) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.Accept, bytes32(0));
        if (bits != 0) revert ActionRefused(bits);
        _settle(requestId, Status.Accepted, OUTCOME_ACCEPTED);
    }

    /// @notice Customer: reject the delivered result inside the review window. Refunded in full; the listing's public
    /// rejection count goes up by one.
    function reject(uint256 requestId, bytes32 note) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.Reject, bytes32(0));
        if (bits != 0) revert ActionRefused(bits);
        _listings[_requests[requestId].listingId].rejected += 1;
        _refund(requestId, Status.Rejected, OUTCOME_REJECTED, note);
    }

    /// @notice Anyone: after the review window, a delivered request that nobody accepted or rejected is released.
    function release(uint256 requestId) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.Release, bytes32(0));
        if (bits != 0) revert ActionRefused(bits);
        _settle(requestId, Status.Released, OUTCOME_RELEASED);
    }

    /// @notice Anyone: after the delivery deadline, a request that was never delivered is refunded to the customer.
    function refundLate(uint256 requestId) external {
        uint256 bits = _actionBits(requestId, msg.sender, Action.RefundLate, bytes32(0));
        if (bits != 0) revert ActionRefused(bits);
        _refund(requestId, Status.Refunded, OUTCOME_LATE, bytes32(0));
    }

    /// @notice Withdraw everything credited to the caller in one token (payouts, fees or refunds) to `to`.
    function withdraw(address token, address to) external nonReentrant returns (uint256 amount) {
        if (to == address(0)) revert ZeroAddress();
        amount = credit[token][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credit[token][msg.sender] = 0;
        credited[token] -= amount;
        _safeTransfer(token, to, amount);
        emit Withdrawn(msg.sender, token, to, amount);
    }

    // =========================================================================================================
    // Views: reason bits before anyone signs
    // =========================================================================================================

    /// @notice Reason bits for creating a listing with these values from `creator` (0 = fine).
    function checkListing(ListingInit calldata init) external view returns (uint256) {
        return M.listingBits(
            init.price, init.deliverWindow, init.reviewWindow, init.maxOpen, init.token.code.length > 0, init.specHash
        );
    }

    /// @notice Reason bits for updating listing `listingId` from `caller` (0 = fine).
    function checkListingUpdate(
        uint256 listingId,
        address caller,
        uint128 price,
        uint32 deliverWindow,
        uint32 reviewWindow,
        uint16 maxOpen,
        bytes32 specHash
    ) public view returns (uint256 bits) {
        Listing storage l = _listings[listingId];
        if (l.creator == address(0)) return M.L_UNKNOWN_LISTING;
        if (l.creator != caller) bits |= M.L_NOT_CREATOR;
        bits |= M.listingBits(price, deliverWindow, reviewWindow, maxOpen, true, specHash);
    }

    /// @notice Reason bits for `customer` paying for one task of `listingId` (0 = the payment would go through).
    function checkRequest(uint256 listingId, address customer, bytes32 inputHash, uint128 maxAmount, uint32 expectedVersion)
        public
        view
        returns (uint256 bits)
    {
        Listing storage l = _listings[listingId];
        if (customer == address(0)) bits |= M.R_ZERO_CUSTOMER;
        if (inputHash == bytes32(0)) bits |= M.R_EMPTY_INPUT;
        if (l.creator == address(0)) return bits | M.R_UNKNOWN_LISTING;
        if (l.paused) bits |= M.R_PAUSED;
        if (l.price > maxAmount) bits |= M.R_PRICE_ABOVE_MAX;
        if (l.version != expectedVersion) bits |= M.R_VERSION_CHANGED;
        if (l.open >= l.maxOpen) bits |= M.R_LISTING_FULL;
        if (customer == l.creator) bits |= M.R_SELF_PURCHASE;
        if (customer != address(0)) {
            (bool okA, uint256 allowance) = _readUint(l.token, abi.encodeCall(IZemmixERC20.allowance, (customer, address(this))));
            if (!okA || allowance < l.price) bits |= M.R_ALLOWANCE_LOW;
            (bool okB, uint256 balance) = _readUint(l.token, abi.encodeCall(IZemmixERC20.balanceOf, (customer)));
            if (!okB || balance < l.price) bits |= M.R_BALANCE_LOW;
        }
    }

    /// @notice Reason bits for `actor` taking `action` on `requestId` now (0 = allowed). Action numbers: 1 deliver, 2 decline,
    /// 3 accept, 4 reject, 5 release, 6 refundLate. For deliver pass a non-zero result hash, else any value.
    function checkAction(uint256 requestId, address actor, uint8 action, bytes32 resultHash) external view returns (uint256) {
        if (action == 0 || action > uint8(Action.RefundLate)) return M.A_UNKNOWN_ACTION;
        return _actionBits(requestId, actor, Action(action), resultHash);
    }

    /// @notice Gross, fee and net for one task of `listingId` at its current price.
    function quote(uint256 listingId) external view returns (uint256 gross, uint256 fee, uint256 net) {
        gross = _listings[listingId].price;
        (fee, net) = M.split(gross, FEE_BPS);
    }

    function getListing(uint256 listingId) external view returns (Listing memory) {
        return _listings[listingId];
    }

    function getRequest(uint256 requestId) external view returns (Request memory) {
        return _requests[requestId];
    }

    function listingsOf(address creator) external view returns (uint256[] memory) {
        return _listingsOf[creator];
    }

    function requestsOfCustomerCount(address customer) external view returns (uint256) {
        return _requestsOfCustomer[customer].length;
    }

    /// @notice Request ids of a customer, newest last; `offset`/`limit` page through long histories.
    function requestsOfCustomer(address customer, uint256 offset, uint256 limit) external view returns (uint256[] memory) {
        return _slice(_requestsOfCustomer[customer], offset, limit);
    }

    function requestsOfListingCount(uint256 listingId) external view returns (uint256) {
        return _requestsOfListing[listingId].length;
    }

    function requestsOfListing(uint256 listingId, uint256 offset, uint256 limit) external view returns (uint256[] memory) {
        return _slice(_requestsOfListing[listingId], offset, limit);
    }

    // =========================================================================================================
    // Internals
    // =========================================================================================================

    function _actionBits(uint256 requestId, address actor, Action action, bytes32 resultHash)
        internal
        view
        returns (uint256 bits)
    {
        Request storage r = _requests[requestId];
        if (r.status == Status.None) return M.A_UNKNOWN_REQUEST;
        uint256 t = block.timestamp;
        if (action == Action.Deliver) {
            if (r.status != Status.Paid) bits |= M.A_WRONG_STATUS;
            if (actor != r.creator) bits |= M.A_NOT_CREATOR;
            if (t > r.deliverBy) bits |= M.A_TOO_LATE;
            if (resultHash == bytes32(0)) bits |= M.A_EMPTY_RESULT;
        } else if (action == Action.Decline) {
            if (r.status != Status.Paid) bits |= M.A_WRONG_STATUS;
            if (actor != r.creator) bits |= M.A_NOT_CREATOR;
        } else if (action == Action.Accept) {
            if (r.status != Status.Delivered) bits |= M.A_WRONG_STATUS;
            if (actor != r.customer) bits |= M.A_NOT_CUSTOMER;
        } else if (action == Action.Reject) {
            if (r.status != Status.Delivered) bits |= M.A_WRONG_STATUS;
            if (actor != r.customer) bits |= M.A_NOT_CUSTOMER;
            if (r.status == Status.Delivered && t > r.reviewBy) bits |= M.A_TOO_LATE;
        } else if (action == Action.Release) {
            if (r.status != Status.Delivered) bits |= M.A_WRONG_STATUS;
            else if (t <= r.reviewBy) bits |= M.A_TOO_EARLY;
        } else if (action == Action.RefundLate) {
            if (r.status != Status.Paid) bits |= M.A_WRONG_STATUS;
            else if (t <= r.deliverBy) bits |= M.A_TOO_EARLY;
        } else {
            bits |= M.A_UNKNOWN_ACTION;
        }
    }

    function _settle(uint256 requestId, Status status, uint8 outcome) internal {
        Request storage r = _requests[requestId];
        (uint256 fee, uint256 net) = M.split(r.amount, r.feeBps);
        _close(r, status);
        _listings[r.listingId].settled += 1;
        credit[r.token][r.creator] += net;
        if (fee > 0) credit[r.token][FEE_RECIPIENT] += fee;
        r.receipt = M.receiptId(_parties(requestId), r.amount, fee, net, r.inputHash, r.resultHash, outcome);
        emit TaskSettled(requestId, r.listingId, r.creator, r.customer, r.token, r.amount, fee, net, outcome, r.receipt);
    }

    function _refund(uint256 requestId, Status status, uint8 outcome, bytes32 note) internal {
        Request storage r = _requests[requestId];
        _close(r, status);
        _listings[r.listingId].refunded += 1;
        credit[r.token][r.customer] += r.amount;
        r.receipt = M.receiptId(_parties(requestId), r.amount, 0, 0, r.inputHash, r.resultHash, outcome);
        emit TaskRefunded(requestId, r.listingId, r.customer, r.creator, r.token, r.amount, outcome, note, r.receipt);
    }

    /// @dev Moves the request's escrow into credits (the caller assigns them) and frees one open slot of its listing.
    function _close(Request storage r, Status status) internal {
        r.status = status;
        r.closedAt = uint64(block.timestamp);
        _listings[r.listingId].open -= 1;
        escrowed[r.token] -= r.amount;
        credited[r.token] += r.amount;
    }

    function _parties(uint256 requestId) internal view returns (bytes32) {
        Request storage r = _requests[requestId];
        return M.parties(requestId, r.listingId, r.customer, r.creator, r.token);
    }

    function _slice(uint256[] storage a, uint256 offset, uint256 limit) internal view returns (uint256[] memory out) {
        uint256 n = a.length;
        if (offset >= n) return new uint256[](0);
        uint256 end = offset + limit;
        if (end > n || end < offset) end = n;
        out = new uint256[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = a[i];
        }
    }

    function _readUint(address token, bytes memory data) internal view returns (bool ok, uint256 value) {
        if (token.code.length == 0) return (false, 0);
        bytes memory ret;
        (ok, ret) = token.staticcall(data);
        if (!ok || ret.length < 32) return (false, 0);
        value = abi.decode(ret, (uint256));
    }

    /// @dev Accepts tokens that return true and tokens that return nothing (USDT style); refuses false and reverts.
    function _safeTransferFrom(address token, address from, address to, uint256 amount) internal {
        (bool ok, bytes memory ret) = token.call(abi.encodeWithSelector(0x23b872dd, from, to, amount));
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }

    function _safeTransfer(address token, address to, uint256 amount) internal {
        if (token.code.length == 0) revert TransferFailed();
        (bool ok, bytes memory ret) = token.call(abi.encodeWithSelector(0xa9059cbb, to, amount));
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool)))) revert TransferFailed();
    }
}
