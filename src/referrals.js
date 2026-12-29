// Referral rewards: for every 10 businesses that sign up with an owner's code and pay for a plan, the
// owner gets 1 month free (120 paying businesses = 1 year). The database gives the months
// (reward_referral); this is how the Refer screens explain where an owner stands.
// Commission partners earn their share of payments instead and get no free months.
export const referralRules = { per: 10, months: 1 };

/**
 * @param {{ signed_up?: number, paying?: number, months_given?: number, is_partner?: boolean } | null} stats
 */
export function referralProgress(stats) {
  const paying = Number(stats?.paying) || 0;
  const signedUp = Number(stats?.signed_up) || 0;
  const partner = Boolean(stats?.is_partner);
  return {
    signedUp,
    paying,
    partner,
    // Free months given so far (from the database), and paying businesses still needed for the next one.
    months: Number(stats?.months_given) || 0,
    toNext: partner ? 0 : referralRules.per - (paying % referralRules.per)
  };
}
