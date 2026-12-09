'use strict';

function formatStarterAssignment(goal,idea,limit){
  const prefix='Project goal: ',suffix='\n\nAssignment: '+idea;
  const maxGoal=limit-prefix.length-suffix.length;
  if(goal.length<=maxGoal)return {text:prefix+goal+suffix,shortened:false};
  // Do not leave an unpaired surrogate if the excerpt ends inside a character.
  const excerpt=goal.slice(0,maxGoal-1).replace(/[\uD800-\uDBFF]$/,'');
  return {text:prefix+excerpt+'…'+suffix,shortened:true};
}

module.exports={formatStarterAssignment};
