const fs = require('fs');
const password = name => fs.readFileSync('/run/zen-db/' + name, 'utf8');
const admin = db.getSiblingDB('admin');
const adminUser = { user: 'zenAdmin', pwd: password('admin') };
const hello = admin.runCommand({ hello: 1 });
if (!hello.setName && hello.isreplicaset) {
  admin.runCommand({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: 'mongo:27017' }] } });
}
while (!admin.runCommand({ hello: 1 }).isWritablePrimary) sleep(1000);
try {
  admin.auth(adminUser);
} catch {
  admin.createUser({ user: 'zenAdmin', pwd: password('admin'), roles: ['root'] });
  admin.auth(adminUser);
}
if (!admin.getUser('search')) admin.createUser({
  user: 'search', pwd: password('search/password'), roles: ['searchCoordinator'],
});
const goc = db.getSiblingDB('goc');
if (!goc.getUser('zen')) goc.createUser({
  user: 'zen', pwd: password('app'), roles: ['readWrite', 'dbAdmin'],
});
