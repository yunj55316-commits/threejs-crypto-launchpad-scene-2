/*
 * The bonding curve every Solana launch from this app uses, on Meteora's Dynamic Bonding Curve (DBC).
 * Kept free of React and browser APIs so it can be checked from a script.
 */
import {
  ActivationType,
  BaseFeeMode,
  buildCurveWithMarketCap,
  CollectFeeMode,
  MigrationFeeOption,
  MigrationOption,
  TokenAuthorityOption,
  TokenDecimal,
  TokenType,
} from "@meteora-ag/dynamic-bonding-curve-sdk";

export const SOL_ECONOMICS = {
  supply: 1_000_000_000,
  /** Market cap in SOL when the curve opens. */
  openCap: 30,
  /** Market cap in SOL at which the token graduates to Meteora DAMM v2. */
  graduationCap: 420,
  /** The trading fee starts here and falls to the normal fee, to make sniping expensive. */
  sniperFeeBps: 5000,
  sniperSeconds: 60,
};

export function curveConfig(feeBps: number, creatorShare: number) {
  return buildCurveWithMarketCap({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: TokenDecimal.SIX,
      tokenQuoteDecimal: 9,
      // No one can mint more or rewrite the metadata afterwards
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: SOL_ECONOMICS.supply,
      leftover: 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerExponential,
        feeSchedulerParam: {
          startingFeeBps: SOL_ECONOMICS.sniperFeeBps,
          endingFeeBps: feeBps,
          numberOfPeriod: SOL_ECONOMICS.sniperSeconds,
          totalDuration: SOL_ECONOMICS.sniperSeconds,
        },
      },
      dynamicFeeEnabled: false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: creatorShare,
      poolCreationFee: 0,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.FixedBps100,
      migrationFee: { feePercentage: 0, creatorFeePercentage: 0 },
    },
    // All graduated liquidity is permanently locked
    liquidityDistribution: {
      partnerPermanentLockedLiquidityPercentage: 50,
      partnerLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: 50,
      creatorLiquidityPercentage: 0,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Timestamp,
    initialMarketCap: SOL_ECONOMICS.openCap,
    migrationMarketCap: SOL_ECONOMICS.graduationCap,
  });
}
