const m = (subject,text,date="2027-04-12",from="billing@openai.com") => ({subject,text,date,from});
const active = {name:"ChatGPT",status:"active",cycle:"monthly"};
const receipt = m("Your OpenAI receipt", "ChatGPT Plus subscription. Total paid USD 20.00.","2027-04-11");
const activated = m("ChatGPT Plus activated", "Thank you for subscribing to ChatGPT Plus. Monthly charge USD 20. Cancel anytime.");
const ar = m("اشتراكك في ChatGPT Plus","تم تفعيل اشتراكك الشهري بمبلغ ٨٥ ريال. يمكنك الإلغاء في أي وقت.");
const schedule = m("ChatGPT Plus monthly subscription", "Next payment on April 25, 2027. USD 20.");
const row=(label,messages,expected)=>({label,messages,expected});
export default [
  row("activation without payment",[activated],{...active,paid:false,amount:20,currency:"USD"}),
  row("Arabic activation with a price",[ar],{...active,paid:false,amount:85,currency:"SAR"}),
  row("receipt then activation",[activated,receipt],{...active,paid:true,paymentNoticeDate:"2027-04-11"}),
  row("activation then receipt",[receipt,{...activated,date:"2027-04-10"}],{...active,paid:true}),
  row("renewal notice only",[schedule],{...active,paid:false,next:"2027-04-25"}),
  row("later reminder never erases payment",[receipt,schedule],{...active,paid:true,next:"2027-04-25"}),
  row("an earlier cycle is not payment for this month",[activated,{...receipt,date:"2027-03-02"}],{...active,paid:false}),
  row("a reactivation does not recover a cancelled receipt",[activated,receipt,m("ChatGPT Plus subscription cancelled","", "2027-04-11")],{...active,paid:false}),
  row("annual still costs per year",[m("Your ChatGPT Plus receipt","Annual subscription. Amount paid USD 240.")],{...active,cycle:"yearly",paid:true}),
  row("separate API receipt",[activated,m("OpenAI receipt","API token usage. Paid USD 40.", "2027-04-14")],{...active,amount:20,paid:false}),
  row("do not borrow currency",[activated,{...receipt,text:"ChatGPT Plus subscription. Total paid SAR 89."}],{...active,paid:false,currency:"USD"}),
  row("keep an explicit upcoming date when a matching receipt arrives later",
    [schedule,{...receipt,date:"2027-04-13"}],{...active,paid:true,next:"2027-04-25"}),
  row("never roll a past date into the next month",
    [{...schedule,text:"Next payment on April 10, 2027. USD 20."},receipt],{...active,paid:true,next:null}),
  row("a different tier cannot supply an upcoming date",
    [activated,{...schedule,subject:"ChatGPT Pro monthly subscription",date:"2027-04-10"}],{...active,paid:false,next:null}),
  row("the latest dated notice wins",
    [schedule,{...schedule,date:"2027-04-11",text:"Next payment on April 23, 2027. USD 20."}],{...active,paid:false,next:"2027-04-25"}),
  row("upgrade ad",[m("Upgrade to ChatGPT Plus", "Get a monthly subscription at $20 per month.")],null),
];
