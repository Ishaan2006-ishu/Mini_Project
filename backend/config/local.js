const port = 27185;
const replica = 'mockmateDev';
const address = '127.0.0.1:' + port;
const uri = 'mongodb://' + address + '/mockmate_development?replicaSet=' + replica + '&directConnection=true';
module.exports = { port, replica, address, uri };
