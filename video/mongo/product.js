load("video/mongo/connected.js");
printjson(database.products.findOne({ _id: "P0" }, { _id: 1, name: 1, category: 1, attributes: 1, variants: 1 }));
