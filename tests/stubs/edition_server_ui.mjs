// Records every form and answers from a queue (cancel when the queue is empty).
export const shown=[];export const answers=[];
export const FormCancelationReason={UserBusy:'UserBusy',UserClosed:'UserClosed'};
export class ActionFormData{constructor(){this.data={type:'action',title:'',body:'',buttons:[]};}
 title(t){this.data.title=String(t);return this;}body(b){this.data.body=String(b);return this;}button(label,icon){this.data.buttons.push([String(label),icon]);return this;}
 header(){return this;}label(){return this;}divider(){return this;}
 show(){shown.push(this.data);const a=answers.shift();return Promise.resolve(a===undefined?{canceled:true,cancelationReason:'UserClosed'}:{canceled:false,selection:a});}}
export class ModalFormData{constructor(){this.data={type:'modal',title:'',fields:[]};}
 title(t){this.data.title=String(t);return this;}textField(l){this.data.fields.push(l);return this;}toggle(l){this.data.fields.push(l);return this;}slider(l){this.data.fields.push(l);return this;}dropdown(l){this.data.fields.push(l);return this;}submitButton(){return this;}header(){return this;}label(){return this;}divider(){return this;}
 show(){shown.push(this.data);return Promise.resolve({canceled:true,cancelationReason:'UserClosed'});}}
export class MessageFormData{title(){return this;}body(){return this;}button1(){return this;}button2(){return this;}show(){return Promise.resolve({canceled:true});}}
