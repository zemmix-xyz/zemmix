// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title ZemmixFeeMath
/// @notice Pure helpers for ZemmixTaskDesk: the platform fee split, listing bounds and reason bits. Internal functions only,
/// so the library is inlined into the desk (one deployment).
library ZemmixFeeMath {
    /// @notice Hard ceiling for the platform fee, in basis points (5 %). The desk's own fee is fixed at deployment below this.
    uint16 internal constant MAX_FEE_BPS = 500;
    uint16 internal constant BPS = 10_000;

    // Listing bounds.
    uint32 internal constant MIN_DELIVER_WINDOW = 5 minutes;
    uint32 internal constant MAX_DELIVER_WINDOW = 30 days;
    uint32 internal constant MIN_REVIEW_WINDOW = 1 hours;
    uint32 internal constant MAX_REVIEW_WINDOW = 14 days;
    uint16 internal constant MAX_OPEN_LIMIT = 1_000;
    /// @notice Price ceiling (1e30 base units) keeps every product below uint128 and rules out absurd listings.
    uint128 internal constant MAX_PRICE = 1e30;

    // ---------------------------------------------------------------------------------------------------------------
    // Reason bits of checkRequest (a customer paying for a task). 0 = the payment would go through.
    // ---------------------------------------------------------------------------------------------------------------
    uint256 internal constant R_UNKNOWN_LISTING = 1 << 0;
    uint256 internal constant R_PAUSED = 1 << 1;
    uint256 internal constant R_PRICE_ABOVE_MAX = 1 << 2;
    uint256 internal constant R_VERSION_CHANGED = 1 << 3;
    uint256 internal constant R_LISTING_FULL = 1 << 4;
    uint256 internal constant R_SELF_PURCHASE = 1 << 5;
    uint256 internal constant R_ALLOWANCE_LOW = 1 << 6;
    uint256 internal constant R_BALANCE_LOW = 1 << 7;
    uint256 internal constant R_EMPTY_INPUT = 1 << 8;
    uint256 internal constant R_ZERO_CUSTOMER = 1 << 9;

    // ---------------------------------------------------------------------------------------------------------------
    // Reason bits of checkAction (deliver / decline / accept / reject / release / refund on one request).
    // ---------------------------------------------------------------------------------------------------------------
    uint256 internal constant A_UNKNOWN_REQUEST = 1 << 0;
    uint256 internal constant A_WRONG_STATUS = 1 << 1;
    uint256 internal constant A_NOT_CREATOR = 1 << 2;
    uint256 internal constant A_NOT_CUSTOMER = 1 << 3;
    uint256 internal constant A_TOO_LATE = 1 << 4;
    uint256 internal constant A_TOO_EARLY = 1 << 5;
    uint256 internal constant A_EMPTY_RESULT = 1 << 6;
    uint256 internal constant A_UNKNOWN_ACTION = 1 << 7;

    // ---------------------------------------------------------------------------------------------------------------
    // Reason bits of checkListing (creating or updating a listing).
    // ---------------------------------------------------------------------------------------------------------------
    uint256 internal constant L_BAD_PRICE = 1 << 0;
    uint256 internal constant L_BAD_DELIVER_WINDOW = 1 << 1;
    uint256 internal constant L_BAD_REVIEW_WINDOW = 1 << 2;
    uint256 internal constant L_BAD_MAX_OPEN = 1 << 3;
    uint256 internal constant L_TOKEN_NO_CODE = 1 << 4;
    uint256 internal constant L_EMPTY_SPEC = 1 << 5;
    uint256 internal constant L_NOT_CREATOR = 1 << 6;
    uint256 internal constant L_UNKNOWN_LISTING = 1 << 7;

    /// @notice Splits a gross payment into the platform fee (rounded down) and the creator's net. fee + net == gross always.
    function split(uint256 gross, uint16 feeBps) internal pure returns (uint256 fee, uint256 net) {
        fee = (gross * feeBps) / BPS;
        net = gross - fee;
    }

    /// @notice Bits for listing parameters that are out of range. tokenHasCode is passed in (the library cannot read code
    /// without an address, and the desk already has it).
    function listingBits(uint128 price, uint32 deliverWindow, uint32 reviewWindow, uint16 maxOpen, bool tokenHasCode, bytes32 specHash)
        internal
        pure
        returns (uint256 bits)
    {
        if (price == 0 || price > MAX_PRICE) bits |= L_BAD_PRICE;
        if (deliverWindow < MIN_DELIVER_WINDOW || deliverWindow > MAX_DELIVER_WINDOW) bits |= L_BAD_DELIVER_WINDOW;
        if (reviewWindow < MIN_REVIEW_WINDOW || reviewWindow > MAX_REVIEW_WINDOW) bits |= L_BAD_REVIEW_WINDOW;
        if (maxOpen == 0 || maxOpen > MAX_OPEN_LIMIT) bits |= L_BAD_MAX_OPEN;
        if (!tokenHasCode) bits |= L_TOKEN_NO_CODE;
        if (specHash == bytes32(0)) bits |= L_EMPTY_SPEC;
    }

    /// @notice The receipt id: one hash that binds every fact of a settled or refunded task, built in two steps
    /// (parties, then amounts and hashes). Anyone can recompute it from the request and the event, so a receipt shown off
    /// chain can be checked against the chain.
    function parties(uint256 requestId, uint256 listingId, address customer, address creator, address token)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(requestId, listingId, customer, creator, token));
    }

    function receiptId(
        bytes32 partiesHash,
        uint256 gross,
        uint256 fee,
        uint256 net,
        bytes32 inputHash,
        bytes32 resultHash,
        uint8 outcome
    ) internal pure returns (bytes32) {
        return keccak256(abi.encode(partiesHash, gross, fee, net, inputHash, resultHash, outcome));
    }
}
