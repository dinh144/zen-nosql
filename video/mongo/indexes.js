load("video/mongo/connected.js");
printjson(database.products.aggregate([{ $listSearchIndexes: {} }, { $project: { _id: 0, name: 1, status: 1, queryable: 1 } }]).toArray());
