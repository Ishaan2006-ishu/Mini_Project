const { Limit } = require('../models/Lab')
const { digest } = require('./pricing')
const { check } = require('./interviewConfig')
async function quota(user, activity, maximum, minutes) {
  const size = minutes * 60000
  const slot = Math.floor(Date.now()/size)
  const _id = digest([user,activity,slot])
  const used = await Limit.findOneAndUpdate({_id},{$inc:{used:1},$setOnInsert:{expiresAt:new Date((slot+2)*size)}},
    {upsert:true,returnDocument:'after'})
  check(used.used<=maximum,429,'Request quota reached. Try again later.')
}
module.exports = {quota}
