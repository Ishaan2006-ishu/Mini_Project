const {Schema,model}=require('mongoose')

// One revision counter covers the active plan, its proposed replacement and student actions.
module.exports=model('PrepPlan',new Schema({
  _id:String, user:{type:String,required:true,immutable:true}, revision:{type:Number,required:true},
  active:Object, proposal:Object, completed:[Object], messages:[Object],
  generating:{key:String,until:Date},
},{autoIndex:false,autoCreate:false,strict:'throw',timestamps:true}))
