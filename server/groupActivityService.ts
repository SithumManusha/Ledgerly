import type { SharedBill, SharedGroup, SharedGroupMember, SharedSettlement } from "../drizzle/schema";

export interface GroupActivity {
  id: string;
  actorName: string;
  action: "GROUP_CREATED" | "MEMBER_ADDED" | "BILL_RECORDED" | "SETTLEMENT_UPDATED" | "PAYMENT_EVIDENCE" | "SETTLEMENT_VERIFIED";
  title: string;
  description: string;
  amountCents?: number;
  currency: string;
  evidenceUrl?: string;
  timestamp: string;
}

const MAX_ACTIVITIES = 50;

/** Evidence links are typed in by users, so only pass on ones that are safe to open. */
function safeLink(url: string | null) {
  return url && /^(https?:\/\/|\/(?!\/))/i.test(url) ? url : undefined;
}

/**
 * Builds a group's timeline from its stored members, bills and settlements.
 * Each settlement appears once, with its latest status; deleted bills drop out.
 */
export function buildGroupActivities(params: {
  group: SharedGroup;
  members: SharedGroupMember[];
  bills: SharedBill[];
  settlements: SharedSettlement[];
  /** Names of the users who created bills or updated settlements. */
  userNames: Map<number, string>;
}): GroupActivity[] {
  const { group, members, bills, settlements, userNames } = params;
  const memberName = (id: number | null) => members.find(member => member.id === id)?.displayName ?? "a former member";
  const userName = (id: number) => userNames.get(id) ?? "Group owner";
  const currency = group.currency;

  const activities: GroupActivity[] = [
    {
      id: `group-${group.id}`,
      actorName: userName(group.ownerUserId),
      action: "GROUP_CREATED",
      title: "Created the group",
      description: group.name,
      currency,
      timestamp: group.createdAt.toISOString(),
    },
    ...members.map((member): GroupActivity => ({
      id: `member-${member.id}`,
      actorName: member.displayName,
      action: "MEMBER_ADDED",
      title: "Joined the group",
      description: `${member.displayName} is now part of ${group.name}.`,
      currency,
      timestamp: member.createdAt.toISOString(),
    })),
    ...bills.map((bill): GroupActivity => ({
      id: `bill-${bill.id}`,
      actorName: userName(bill.createdByUserId),
      action: "BILL_RECORDED",
      title: bill.description,
      description: `${bill.payerMemberId ? `Paid by ${memberName(bill.payerMemberId)}, ` : ""}${bill.allocationMethod} split.`,
      amountCents: bill.totalCents,
      currency,
      timestamp: bill.createdAt.toISOString(),
    })),
    ...settlements.map((settlement): GroupActivity => {
      const evidenceUrl = safeLink(settlement.evidenceUrl);
      const details = [settlement.paymentMethod, settlement.referenceNote].filter(Boolean).join(", ");
      return {
        id: `settlement-${settlement.id}`,
        actorName: userName(settlement.updatedByUserId),
        action: settlement.status === "verified" ? "SETTLEMENT_VERIFIED" : evidenceUrl ? "PAYMENT_EVIDENCE" : "SETTLEMENT_UPDATED",
        title: `Settlement ${settlement.status}`,
        description: `${memberName(settlement.fromMemberId)} to ${memberName(settlement.toMemberId)}${details ? ` (${details})` : ""}.`,
        amountCents: settlement.amountCents,
        currency,
        evidenceUrl,
        timestamp: settlement.updatedAt.toISOString(),
      };
    }),
  ];

  return activities
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, MAX_ACTIVITIES);
}
