import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/trpc";

function createMockContext(userId = 801): TrpcContext {
  return {
    user: {
      id: userId,
      openId: `user-${userId}`,
      email: `user${userId}@ledgerly.local`,
      name: "Sithum Manusha",
      loginMethod: "local",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastActiveAt: new Date(),
    },
    req: {
      headers: {},
      cookies: {},
    } as any,
    res: {
      cookie: () => {},
      clearCookie: () => {},
    } as any,
  };
}

const now = new Date();
const today = now.toISOString().slice(0, 10);
const monthKey = today.slice(0, 7);

type Caller = ReturnType<typeof appRouter.createCaller>;

function addExpense(caller: Caller, amount: number, category: "Shopping" | "Housing" | "Transport") {
  return caller.expenses.create({ amountCents: amount * 100, transactionDate: today, description: `${category} test`, category });
}

describe("Financial health, simulator and Copilot", () => {
  it("scores savings from the amount saved, not the savings goal", async () => {
    const caller = appRouter.createCaller(createMockContext(801));
    await addExpense(caller, 10_000, "Housing");
    await caller.savingsGoal.upsert({ targetCents: 1_000_000_000, currentCents: 0, targetDate: "2027-12-31" });

    const nothingSaved = await caller.intelligence.getHealthAndForecasts({ monthKey });
    expect(nothingSaved.metrics.savingsRunwayMonths).toBe(0);
    expect(nothingSaved.breakdown.savingsRate).toBe(5);

    await caller.savingsGoal.upsert({ targetCents: 1_000_000_000, currentCents: 1_000_000_000, targetDate: "2027-12-31" });
    const goalReached = await caller.intelligence.getHealthAndForecasts({ monthKey });
    expect(goalReached.metrics.savingsRunwayMonths).toBeGreaterThan(6);
    expect(goalReached.breakdown.savingsRate).toBe(35);
    expect(goalReached.score).toBe(nothingSaved.score + 30);
  });

  it("simulates What-If scenarios from recorded spending and savings", async () => {
    const caller = appRouter.createCaller(createMockContext(802));
    const input = { discretionaryCutPct: 50, majorPurchaseCents: 10_000_000, monthlyIncomeChangeCents: 0, monthKey };
    expect((await caller.intelligence.simulateWhatIf(input)).hasData).toBe(false);

    await addExpense(caller, 100_000, "Housing");
    await caller.savingsGoal.upsert({ targetCents: 900_000_000, currentCents: 45_000_000, targetDate: "2027-12-31" });
    const simulation = await caller.intelligence.simulateWhatIf(input);

    // 60% of spending is discretionary, so a 50% cut lowers LKR 100,000 to LKR 70,000.
    expect(simulation.simulatedMonthlyBurnCents).toBe(7_000_000);
    expect(simulation.baselineRunwayMonths).toBe(4.5);
    expect(simulation.simulatedRunwayMonths).toBe(5);
    expect(simulation.riskLevel).toBe("MODERATE_RISK");
    expect(simulation.projectedTimeline).toHaveLength(6);
  });

  it("answers Copilot questions with the user's own figures", async () => {
    const caller = appRouter.createCaller(createMockContext(803));
    const prompt = "Can I afford a weekend trip to Ella for 40,000 LKR?";
    expect((await caller.intelligence.askCopilot({ prompt })).answer).toContain("Not enough data yet");

    await addExpense(caller, 50_000, "Transport");
    expect((await caller.intelligence.askCopilot({ prompt })).answer).toContain("no savings recorded");

    await caller.savingsGoal.upsert({ targetCents: 900_000_000, currentCents: 40_000_000, targetDate: "2027-12-31" });
    expect((await caller.intelligence.askCopilot({ prompt })).answer).toContain("**10.0%** of your liquid reserves");

    const { answer } = await caller.intelligence.askCopilot({ prompt: "How can I cut my spending?" });
    expect(answer).toContain("**Transport** at **LKR 50,000** (100%");
  });
});

describe("Notifications and group activity", () => {
  it("creates budget notifications only from the user's own spending", async () => {
    const caller = appRouter.createCaller(createMockContext(804));
    expect(await caller.notifications.list()).toEqual([]);

    await caller.budgets.upsert({ monthKey, category: "Shopping", limitCents: 1_000_000 });
    await addExpense(caller, 8_500, "Shopping");
    const [warning] = await caller.notifications.list();
    expect(warning).toMatchObject({ type: "BUDGET_WARNING", title: "Shopping budget at 85%", link: "/budgets" });

    // Reading the list again gives the same id, which is what keeps a notification marked as read.
    expect((await caller.notifications.list())[0]!.id).toBe(warning!.id);

    await addExpense(caller, 2_000, "Shopping");
    const overLimit = await caller.notifications.list();
    expect(overLimit).toHaveLength(1);
    expect(overLimit[0]!.title).toBe("Shopping budget used up");
    expect(overLimit[0]!.id).not.toBe(warning!.id);

    expect(await appRouter.createCaller(createMockContext(805)).notifications.list()).toEqual([]);
  });

  it("builds the group timeline and settlement notifications from stored records", async () => {
    const caller = appRouter.createCaller(createMockContext(807));
    const group = (await caller.shared.createGroup({ name: "Boarding house", currency: "LKR" }))!;
    const nimal = (await caller.shared.addMember({ groupId: group.id, displayName: "Nimal" }))!;
    const kamala = (await caller.shared.addMember({ groupId: group.id, displayName: "Kamala" }))!;
    await caller.shared.addBill({
      groupId: group.id,
      description: "Water bill",
      category: "Bills & utilities",
      totalCents: 400_000,
      allocationMethod: "equal",
      billDate: today,
      payerMemberId: nimal.id,
      shares: [{ memberId: nimal.id, inputValue: 1 }, { memberId: kamala.id, inputValue: 1 }],
    });
    const settlement = { groupId: group.id, fromMemberId: kamala.id, toMemberId: nimal.id, amountCents: 200_000 };
    await caller.shared.upsertSettlement({ ...settlement, status: "paid", evidenceUrl: "javascript:alert(1)" });

    const activities = await caller.shared.getActivityStream({ groupId: group.id });
    expect(activities.map(item => item.action).sort()).toEqual([
      "BILL_RECORDED", "GROUP_CREATED", "MEMBER_ADDED", "MEMBER_ADDED", "SETTLEMENT_UPDATED",
    ]);
    expect(activities.find(item => item.action === "BILL_RECORDED")).toMatchObject({
      actorName: "Sithum Manusha", title: "Water bill", description: "Paid by Nimal, equal split.", amountCents: 400_000,
    });
    expect(activities.find(item => item.action === "SETTLEMENT_UPDATED")!.evidenceUrl).toBeUndefined();

    const [paid] = await caller.notifications.list();
    expect(paid).toMatchObject({
      type: "SETTLEMENT", title: "Settlement marked as paid", message: "Kamala to Nimal: LKR 2,000 in Boarding house.",
    });
    await caller.shared.upsertSettlement({ ...settlement, status: "verified" });
    const afterVerify = await caller.notifications.list();
    expect(afterVerify.map(item => item.title)).toEqual(["Settlement verified"]);

    const outsider = appRouter.createCaller(createMockContext(808));
    await expect(outsider.shared.getActivityStream({ groupId: group.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await outsider.notifications.list()).toEqual([]);
  });
});
