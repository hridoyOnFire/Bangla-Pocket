// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title BatchPay
/// @notice Sends USDC directly from a payer to multiple recipients atomically.
/// @dev Amounts use USDC base units (6 decimals). Duplicate recipients are allowed.
/// Batch payments never route funds through this contract. Unsolicited ERC-20
/// transfers cannot be prevented and cannot be recovered by this contract.
contract BatchPay is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_RECIPIENTS = 100;
    IERC20 public immutable usdc;

    error ZeroTokenAddress();
    error LengthMismatch();
    error EmptyBatch();
    error TooManyRecipients();
    error InvalidRecipient(uint256 index);
    error InvalidAmount(uint256 index);

    event Paid(address indexed sender, address indexed recipient, uint256 amount, uint256 index);
    event BatchSent(address indexed sender, uint256 count, uint256 total);

    /// @param usdc_ Arc Testnet USDC: 0x3600000000000000000000000000000000000000.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroTokenAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Pays each recipient directly from the caller in one transaction.
    /// @dev Approve exactly the sum of amounts before calling. All entries are
    /// validated before transfers; any failed transfer reverts the entire batch.
    /// Duplicate recipients are allowed and receive a transfer for each entry.
    /// @param recipients Recipients, excluding zero, this contract, and the caller.
    /// @param amounts Positive amounts in USDC base units, paired with recipients.
    /// @return total Sum of all amounts, computed with checked arithmetic.
    function batchTransfer(address[] calldata recipients, uint256[] calldata amounts)
        external
        nonReentrant
        returns (uint256 total)
    {
        uint256 count = recipients.length;
        if (count != amounts.length) revert LengthMismatch();
        if (count == 0) revert EmptyBatch();
        if (count > MAX_RECIPIENTS) revert TooManyRecipients();

        for (uint256 i; i < count; ++i) {
            address recipient = recipients[i];
            if (recipient == address(0) || recipient == address(this) || recipient == msg.sender) {
                revert InvalidRecipient(i);
            }
            if (amounts[i] == 0) revert InvalidAmount(i);
            total += amounts[i];
        }

        for (uint256 i; i < count; ++i) {
            usdc.safeTransferFrom(msg.sender, recipients[i], amounts[i]);
            emit Paid(msg.sender, recipients[i], amounts[i], i);
        }

        emit BatchSent(msg.sender, count, total);
    }

    /// @notice Sums amounts with checked arithmetic for an approval preview.
    /// @dev Does not validate batch size or positivity; an empty array returns zero.
    /// @param amounts Amounts in USDC base units.
    /// @return total Sum of the supplied amounts.
    function totalOf(uint256[] calldata amounts) external pure returns (uint256 total) {
        for (uint256 i; i < amounts.length; ++i) {
            total += amounts[i];
        }
    }
}
