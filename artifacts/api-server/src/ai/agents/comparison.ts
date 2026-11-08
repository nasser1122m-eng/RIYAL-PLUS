import { eq, isNull } from "drizzle-orm";
import {
  db,
  comparisonRulesTable,
  creditCardsTable,
  investmentPlatformsTable,
} from "@workspace/db";
import type { AgentModule } from "../types";
import { createTask, logAgent, transition } from "../tasks";
import { ruleTarget } from "../comparison-rules";
import { scoreCard, scorePlatform } from "./scoring";

export const comparisonAgent: AgentModule = {
  key: "comparison_agent",
  plan: async (input) => {
    const result = await createTask({
      agentKey: "comparison_agent",
      type: "run_comparisons",
      titleAr: "حساب قوائم المقارنة",
      descriptionAr: input.scope?.noteAr ?? "",
      createdByUserId: input.userId,
    });
    const taskIds = result.created ? [result.task.id] : [];
    return {
      createdTasks: taskIds.length,
      summaryAr: result.created
        ? "أُنشئت مهمة حساب قوائم المقارنة."
        : "توجد مهمة حساب مقارنة مفتوحة بالفعل.",
      details: { taskIds },
    };
  },
  handleTask: async (ctx) => {
    await ctx.log("بدأ الحساب باستخدام القواعد الثابتة دون نموذج لغوي.");
    const rules = await db
      .select()
      .from(comparisonRulesTable)
      .where(eq(comparisonRulesTable.isActive, true));
    const cards = await db
      .select()
      .from(creditCardsTable)
      .where(isNull(creditCardsTable.archivedAt));
    const platforms = await db
      .select()
      .from(investmentPlatformsTable)
      .where(isNull(investmentPlatformsTable.archivedAt));
    const computed = rules.map((rule) => {
      const scored =
        ruleTarget(rule.key) === "card"
          ? cards
              .map((c) => scoreCard(c, rule.key, rule.weights))
              .filter((x): x is NonNullable<typeof x> => Boolean(x))
          : platforms
              .map((p) => scorePlatform(p, rule.weights))
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
      scored.sort((a, b) => b.score - a.score);
      return {
        key: rule.key,
        nameAr: rule.nameAr,
        weights: rule.weights,
        top: scored.slice(0, 10),
      };
    });
    const leader = computed.find((r) => r.key === "cards_cashback")?.top[0];
    const summary = `حُدّثت ${computed.length} قوائم مقارنة${leader ? `؛ تصدرت بطاقة ${leader.nameAr} قائمة الكاش باك` : ""}.`;
    await logAgent({
      agentKey: "comparison_agent",
      kind: "info",
      taskId: ctx.task.id,
      messageAr: summary,
    });
    await transition(ctx.task.id, "published", {
      noteAr: summary,
      resultSummaryAr: summary,
      result: { computedAt: new Date().toISOString(), rules: computed },
    });
  },
};
