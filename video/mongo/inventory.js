load("video/mongo/connected.js");
print(EJSON.stringify(database.inventory.findOne({ _id: process.env.VIDEO_PROOF_SKU }, { _id: 1, available: 1, held: 1 })));
