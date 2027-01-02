// Input is the normalized subject and text from email-subscriptions. Only
// return event flags. Never retain the surrounding text of a match.
function fact(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const left = text.slice(Math.max(0, match.index - 95), match.index + Number(match[0].startsWith(" "))).split(/[.!?؟;؛]/).pop()!;
      const right = text.slice(match.index + match[0].length, match.index + match[0].length + 95).split(/[.!?؟;؛]/)[0]!;
      // "If your plan is cancelled", "will be charged", and refund policy
      // language describe possibilities. Keep a genuine event in another clause.
      if (/\b(?:if|once|when|after) you (?:subscribe|sign up|activate|upgrade|join)\b|(?:اذا|بعد ان|عندما) (?:اشتركت|تشترك|قمت بالاشتراك)/.test(left)) continue;
      if (/\b(?:if|unless|whether|when|in case|how to|before|until)\b[^,]*$|(?:^|\s)(?:اذا|في حال|عند|قبل|حتي|حتى|كيف|ما لم|ان تم) [^،]*$/.test(left)) continue;
      if (/\b(?:never|not|wasn't|hasn't|haven't|weren't|couldn't|didn't|will be|would be|may be|might be|can be|to be|being|previously|last)\s*$|(?:^|\s)(?:لم|لن|قد|لا|غير|سيتم|سوف يتم)\s*$/.test(left)) continue;
      if (/\b(?:unless|if|depending on)\b|(?:^|\s)(?:ما لم|اذا|في حال)\s/.test(right)) continue;
      if (/^\s*(?:[?؟]|by mistake\?|بالخطا[?؟])/.test(text.slice(match.index + match[0].length))) continue;
      return true;
    }
  }
  return false;
}

export function billingEvents(text: string) {
  const value = text.replace(/[’‘]/g, "'").replace(/[‐‑–—]/g, "-");
  const cancelled = fact(value, [
    /\b(?:recurring billing|automatic payments?) (?:has been |is |was )?(?:now )?(?:turned |switched |set to )?(?:off|disabled|stopped)|\b(?:turned off|disabled|stopped) (?:your |the )?(?:recurring billing|automatic payments?)\b/g,
    /\b(?:you|your (?:card|account)) (?:will not|won't) be (?:billed|charged) again\b/g,
    /(?:تم (?:تعطيل|ايقاف) (?:الفوتره المتكرره|الخصم التلقائي|الدفع التلقائي)|لن يتم (?:خصم|تحصيل) (?:اي )?(?:مبلغ|رسوم) (?:اخرى|مجددا))/g,
    /\b(?:subscription|membership|plan) (?:is |has been )?(?:set|scheduled) to (?:be )?(?:cancell?ed|cancel|end|expire)\b|\b(?:subscription|plan|membership) (?:has been |was )?cancell?ed at the end\b/g,
    /\b(?:subscription|membership|plan|pass|trial|auto[ -]?renewal) (?:has been |was |is |has |is now |successfully |was successfully )?(?:cancelled|canceled|expired|ended|paused|suspended|on hold|terminated|discontinued|deactivated|set to cancel|scheduled for cancellation)\b/g,
    /\b(?:subscription|membership|plan)(?: (?:to|with|from|for|at) [^.!?;]{1,70})? (?:has (?:not been renewed|been cancell?ed|expired|ended)|was (?:not renewed|cancell?ed)|is (?:no longer active|cancell?ed|set to expire)|will (?:be cancell?ed|end|expire))\b/g,
    /\b(?:cancelled|canceled|terminated|ended) (?:your |my |the )?(?:[\w+.-]+ ){0,4}(?:subscription|membership|plan|trial|auto[ -]?renewal)\b/g,
    /\b(?:subscription|membership|plan|access) (?:will (?:end|expire|be cancell?ed)|ends on|expires on|is expiring on)\b/g,
    /\b(?:subscription|membership|plan|trial) cancellation (?:is |was |has been )?(?:confirmed|confirmation|successful|complete)\b|^cancellation (?:confirmed|confirmation)\b(?![^.!?]{0,24}\b(?:order|flight|reservation|booking)\b)/g,
    /\b(?:will not|won't|no longer|does not|doesn't|isn't going to) (?:automatically |auto[ -]?)?(?:renew|be renewed)\b/g,
    /\bauto(?:matic)?[ -]?renew(?:al)?(?: has been| was| is|:)? (?:turned |switched |set to )?(?:off|disabled|stopped|cancelled|canceled)\b/g,
    /\b(?:turned off|disabled|stopped) (?:your |the )?auto(?:matic)?[ -]?renew(?:al)?\b/g,
    /(?:^|\s)(?:تم |لقد تم |قمنا ب|قمت ب|اكدنا )(?:الغاء|ايقاف|تعليق|تعطيل|انهاء) (?:ال)?(?:اشتراك|عضوي|تجديد|تجرب|باقه)/g,
    /(?:^|\s)(?:الغيت |تم الغاء تجديد |تم تاكيد الغاء |نؤكد الغاء )(?:ال)?(?:اشتراك|عضوي|تجديد|باقه)/g,
    /(?:^|\s)(?:انتهى|انتهت|سينتهي|ستنتهي|سيتم الغاء) (?:صلاحيه )?(?:ال)?(?:اشتراك|عضوي|باقه)|(?:انتهت|انتهى) (?:فتره )?(?:ال)?تجرب/g,
    /(?:اشتراكك|عضويتك|الاشتراك|العضويه) (?:ملغي|ملغى|منتهي|منتهيه|انتهى|انتهت|سينتهي|ستنتهي)|التجديد التلقائي (?:متوقف|ملغي|ملغى|معطل|غير مفعل)/g,
    /(?:تم ايقاف تجديد |تم ايقاف التجديد (?:التلقائي|الالي) ل)(?:ال)?(?:اشتراك|عضوي|باقه)|(?:اشتراكك|عضويتك) (?:لن |لم )(?:يتجدد|تتجدد)/g,
    /لن (?:يتم )?(?:تجديد|يتجدد|تتجدد)|لن (?:نجدد|نقوم بتجديد) (?:ال)?اشتراك/g,
  ]);

  const failed = fact(value, [
    /\bchargeback (?:was |is |has been )?(?:settled|confirmed|completed)|\breversed (?:your |the )?(?:subscription |membership )?payment\b|تم عكس (?:عمليه )?(?:الدفع|الخصم|السداد)/g,
    /تم (?:اصدار|اجراء) (?:عمليه )?استرداد|(?:تم (?:رد|استرجاع|استرداد|ارجاع|اعاده)|استرددنا) (?:لك )?(?:قيمه|ثمن|مبلغ|رسوم|تكلفه) (?:ال)?(?:اشتراك|عضوي|طلب|مشتريات|عمليه|شراء)|(?:تعذر|فشل) (?:تحصيل |خصم |سداد )?رسوم (?:ال)?(?:اشتراك|عضوي)/g,
    /\b(?:we )?(?:couldn't|could not|unable to|failed to|weren't able to|were unable to) (?:successfully )?(?:renew|collect|complete|process|take|charge) (?:the |a |your )?(?:[\w+.-]+ ){0,5}(?:payment|subscription|card|charge|membership)\b/g,
    /\b(?:payment|charge|renewal) (?:couldn't|could not|cannot|can't) be (?:completed|processed|collected)|\b(?:there was (?:a|an) |we (?:had|encountered) (?:a|an) )(?:problem|issue) (?:with |processing )(?:your |the )?payment\b/g,
    /\b(?:payment|charge|transaction|renewal|card) (?:has |has been |was |is )?(?:declined|failed|unsuccessful|rejected|reversed|refunded|past due|not successful)\b/g,
    /\b(?:could not|couldn't|unable to|failed to|did not) (?:collect|charge|bill|renew|process (?:your |the )?payment)\b/g,
    /\b(?:refund (?:has been |was |is )?(?:issued|processed|confirmed|completed)|(?:we(?:'ve| have)?|has been|have been|was|were) refunded|payment not received|payment overdue|past due)\b/g,
    /(?:فشل|تعذر|لم يتم|تم رفض|لم نتمكن من) (?:عمليه |معالجه |تحصيل |اتمام |خصم )?(?:ال)?(?:خصم|دفع|تجديد|سداد|مبلغ|بطاقه|عمليه الدفع)|تم (?:رد|استرداد|ارجاع|اعاده) (?:ال)?(?:مبلغ|مدفوعات|رسوم)/g,
  ]);

  // An invitation to come back must never revive a previous cancellation.
  const winback = /\b(?:resubscribe (?:now|today)|come back (?:and|to|for)|we miss you|win you back|restart your (?:subscription|membership)|reactivate your (?:plan|membership|subscription))\b|اعد (?:الاشتراك|تفعيل اشتراكك)|اشتقنا لك|اشترك من جديد/.test(value);
  const allow = !cancelled && !failed && !winback;
  const renewed = allow && fact(value, [
    /\b(?:subscription|membership|plan|trial) (?:(?:was|has|has been|is) )?(?:automatically |successfully )?renewed\b/g,
    /\b(?:subscription|membership|plan) (?:to|with|from|for|at) [^.!?;]{1,70} (?:has (?:been )?|was )(?:successfully )?renewed\b/g,
    /\b(?:we(?:'ve| have)? |successfully )renewed (?:your |the )?(?:[\w+.-]+ ){0,4}(?:subscription|membership|plan)\b|\brenewal (?:was |is )?(?:successful|complete|confirmed)\b/g,
    /(?:^|\s)(?:تم (?:بنجاح )?تجديد|جددنا|تمت اعاده تجديد) (?:ال)?(?:اشتراك|عضوي|باقه|خطه|خدمه)|(?:تم التجديد|تجدد اشتراكك) بنجاح/g,
  ]);
  const reactivated = allow && fact(value, [
    /\b(?:subscription|membership|plan) (?:(?:was|has|has been|is) )?(?:successfully )?(?:reactivated|restarted|resumed|active again)\b/g,
    /\b(?:you(?:'ve| have)? |we(?:'ve| have)? )(?:successfully )?(?:resubscribed|restarted|reactivated|resumed)\b/g,
    /تم(?:ت)? اعاده (?:تفعيل|تشغيل) (?:ال)?(?:اشتراك|عضوي|باقه|خدمه)|تم استئناف (?:ال)?(?:اشتراك|عضوي|باقه)/g,
  ]);
  const paid = allow && fact(value, [
    /\b(?:payment (?:was |is |has been )?(?:successfully )?(?:received|confirmed|successful|processed|completed)|successfully (?:charged|paid|debited)|(?:we (?:have )?received|thanks for|thank you for) your payment|amount paid|total paid|paid in full|invoice paid)\b/g,
    /\b(?:you (?:were|have been)|you've been|we(?:'ve| have)?|card (?:was|has been)) (?:charged|debited)\b|\b(?:paid|charged|debited)\s*:?\s*(?:(?:sar|usd|eur|gbp|aed)\s*)?[$€£⃁]?\d/g,
    /(?:^|\s)(?:تم (?:خصم|دفع|سداد|تحصيل|استلام (?:ال)?دفع)|تم الدفع|تم السداد|تمت عمليه (?:الدفع|السداد) بنجاح|دفعت |استلمنا دفعتك)/g,
  ]);
  return { cancelled, failed, renewed, reactivated, paid };
}

// Apply the same clause guards to an activation as to payment facts.
// A future billing notice is never proof that payment has settled.
export function activationConfirmed(text: string): boolean {
  return fact(text.replace(/[’‘]/g, "'"), [
    /\b(?:thanks|thank you) for subscribing(?: to|\b)|\byou(?: have|'ve|'re| are) (?:successfully |now |been )?subscribed\b/g,
    /\b(?:your )?(?:subscription|membership)(?: to [^.!?;]{1,50})? (?:has been |is now |is )?(?:confirmed|activated|active|confirmation|started)\b/g,
    /\bwelcome to (?:chat ?gpt (?:pro|plus|go)|claude (?:pro|max))\b/g,
    /(?:^|\s)(?:شكرا (?:لك )?(?:لاشتراكك|علي اشتراكك|على اشتراكك)|(?:لقد )?(?:قمت بالاشتراك|اشتركت) (?:بنجاح |الان )?(?:في|بخدمه)|انت (?:مشترك الان|الان مشترك) في)/g,
    /(?:^|\s)(?:تم (?:تفعيل|تاكيد|بدء|تنشيط) (?:ال)?(?:اشتراك|عضوي)|تم اشتراكك (?:بنجاح|في)|(?:اشتراكك|عضويتك) (?:الان )?(?:نشط|نشطه|مفعل|مفعله))/g,
  ]);
}

export function automaticRenewalConfirmed(text: string): boolean {
  return fact(text.replace(/[’‘]/g, "'"), [
    /\byour (?:[\w+.-]+ ){0,4}(?:subscription|membership|plan) (?:will |is set to )?(?:(?:automatically |auto[ -]?)renew(?:s)?|renew(?:s)? automatically|be renewed automatically)\b/g,
    /\b(?:automatic renewal|auto[ -]?renewal) (?:is |has been )?(?:turned on|enabled) for your (?:[\w+.-]+ ){0,4}(?:subscription|plan|membership)\b/g,
    /(?:^|\s)(?:س?يتجدد اشتراكك|س?تتجدد عضويتك|(?:سيتم|يتم|سوف يتم) تجديد (?:اشتراكك|عضويتك))(?: (?:في|بخدمه) [^،.!?؟؛]{1,42}?)? تلقائيا/g,
    /(?:^|\s)(?:تم تفعيل التجديد التلقائي لاشتراكك|التجديد التلقائي لاشتراكك (?:مفعل|نشط))/g,
  ]);
}
