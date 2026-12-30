/** Direct-mapped, so it never evicts by age: `keys().next()` on a full Map walks every deleted slot first. */
export class PointCache {
  private readonly keys:Float64Array
  private readonly values:Float64Array
  constructor(private readonly slots:number) {this.keys=new Float64Array(slots*2).fill(NaN);this.values=new Float64Array(slots*2)}
  private slot(a:number,l:number):number {
    let h=Math.imul(a|0,0x9e3779b1)^Math.imul((a*1024)|0,0x27d4eb2f)^Math.imul(l|0,0x85ebca6b)^Math.imul((l*1024)|0,0xc2b2ae35)
    h^=h>>>15
    return ((h>>>0)%this.slots)*2
  }
  get(a:number,l:number):readonly[number,number]|undefined {
    const i=this.slot(a,l)
    return this.keys[i]===a&&this.keys[i+1]===l?[this.values[i],this.values[i+1]]:undefined
  }
  set(a:number,l:number,u:number,v:number):void {
    const i=this.slot(a,l)
    this.keys[i]=a;this.keys[i+1]=l;this.values[i]=u;this.values[i+1]=v
  }
  clear():void {this.keys.fill(NaN)}
}
