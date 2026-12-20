load("video/mongo/connected.js");
const { embedding2: vector } = database.products.findOne({ category: "lamp", embedding2: { $exists: true } }, { _id: 0, embedding2: 1 });
const pipeline = [{ $rankFusion: { input: { pipelines: {
  words: [{ $search: { index: "words", compound: { filter: [{ equals: { path: "category", value: "lamp" } }], must: [{ text: { path: "description", query: "orange lamp" } }] } } }, { $limit: 40 }],
  visual: [{ $vectorSearch: { index: "multimodal", path: "embedding2", queryVector: vector, filter: { category: "lamp" }, limit: 40, numCandidates: 400 } }],
} } } }, { $limit: 3 }, { $project: { _id: 1, name: 1, category: 1 } }];
print("Query: $rankFusion( words: $search, visual: $vectorSearch )");
print("Query vector: [omitted] · candidate limit: 400");
for (const row of database.products.aggregate(pipeline)) print(EJSON.stringify(row));
