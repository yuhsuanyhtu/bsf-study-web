// Calendar dates are study dates in Taipei, not UTC instants or week numbers.
export function studyDate(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
export function validMeeting(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function weeklyCourse(courses,today=studyDate()){
 if(!validMeeting(today))return {reason:'invalid-date',course:null};
 const upcoming=courses.filter(c=>!c.series&&validMeeting(c.meeting)&&c.meeting>=today).sort((a,b)=>a.meeting.localeCompare(b.meeting));
 if(!upcoming.length)return {reason:'no-upcoming',course:null};
 const next=upcoming[0];
 if(upcoming.filter(c=>c.meeting===next.meeting).length>1)return {reason:'ambiguous',course:null};
 return {reason:next.available===false?'unavailable':'scheduled',course:next};
}
export function requestedCourse(courses,route){
 const search=new URLSearchParams(route.search||''),hash=new URLSearchParams((route.hash||'').slice(1));
 const value=search.has('lesson')?search.get('lesson'):hash.get('lesson');
 if(value===null)return {explicit:false,course:null};
 const course=courses.find(c=>c.id===value||(/^\d{1,2}$/.test(value)&&!c.series&&c.number===Number(value)));
 return {explicit:true,course:course&&course.available!==false?course:null};
}
