const {Schema, model} = require('mongoose')
const user = {type:String,required:true,immutable:true}
const CodeRun = model('CodeRun', new Schema({
  _id:String, user, problem:String, version:Number, language:String, source:String, input:String,
  mock:String, kind:String, fingerprint:String, status:String, result:Object, coaching:Object, reviewUntil:Date,
  createdAt:Date, completedAt:Date,
}))
const Limit = model('LabLimit',new Schema({_id:String, used:Number, expiresAt:Date}))
const Mock = model('FullMock',new Schema({
  _id:String, user, role:String, company:String, context:Object, difficulty:String,
  stages:[String], index:Number, version:Number, active:Object, results:[Object], problem:String,
  state:String, fingerprint:String, metered:Boolean, createdAt:Date, expiresAt:Date, report:Object,
}))
module.exports = { CodeRun, Limit, Mock }
