load("video/mongo/connected.js");
const filter = { "lines.seller": "U20", created: { $lt: new Date("2026-12-13T00:00:00Z") } };
for (const [plan, hint] of [["natural", { $natural: 1 }], ["seller + created", { "lines.seller": 1, created: -1 }]]) {
  const { nReturned, totalDocsExamined, totalKeysExamined } = database.orders.find(filter).sort({ created: -1 })
    .limit(20).hint(hint).explain("executionStats").executionStats;
  printjson({ plan, returned: nReturned, documents: totalDocsExamined, keys: totalKeysExamined });
}
