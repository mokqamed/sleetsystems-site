import {products,checkoutItems,toy,scan} from './checkout.js';

// Sample prices in cents, kept on the same item for both displays.
const [granola,water]=products;
const item=(code,name,cash,card,photo)=>({code,name,cash,card,photo});
const burger=item('burger','Cheeseburger',1095,1128,0);
const fries=item('fries','French Fries',395,407,1);
const lemonade=item('lemonade','Lemonade',325,335,2);
const chips=item('chips','Potato Chips',249,256,3);
const pretzels=item('pretzels','Pretzels',179,184,4);
const cola=item('cola','Cola',229,236,5);
const apple=item('apple','Apple',99,102,6);
const milk=item('milk','Milk',329,339,7);
const eggs=item('eggs','Eggs',349,359,8);
const latte=item('latte','Latte',450,464,'latte');
const iced=item('iced','Iced Latte',500,515,'iced-latte');
const croissant=item('croissant','Butter Croissant',350,361,'croissant');
const muffin=item('muffin','Chocolate Muffin',375,386,'muffin');

export const catalogs={
  all:{catalog:checkoutItems,order:products},
  cafe:{
    department:'Cafe',ebt:false,groups:['Espresso','Iced Drinks','Tea','Bakery','Breakfast','Lunch','Snacks'],
    catalog:[croissant,muffin,iced,latte],order:[latte,croissant,iced]
  },
  grocery:{
    department:'Grocery',groups:['Produce','Dairy','Bakery','Drinks','Breakfast','Toys','Pantry'],
    catalog:[apple,milk,eggs,granola,water,toy],order:[apple,eggs,granola]
  },
  restaurant:{
    department:'Menu',ebt:false,groups:['Starters','Burgers','Sides','Drinks','Sandwiches','Kids','Desserts'],
    catalog:[burger,fries,lemonade,cola,water,muffin],order:[burger,fries,lemonade]
  },
  convenience:{
    department:'Snacks',groups:['Snacks','Drinks','Grocery','Coffee','Candy','Toys','Household'],
    catalog:[chips,pretzels,cola,water,granola,toy],order:[chips,water,toy]
  }
};

export function sampleCart({order,catalog}){
  return order.reduce((cart,item)=>scan(cart,item.code,catalog),[]);
}

// Only fetch department photos when they're needed. One small sheet supplies
// nine keys. The original café images are shared with the ordering film.
export function productPhotos(defaultPhotos){
  const photos=new Map(defaultPhotos);
  const files=new Map();
  function load(path){
    if(!files.has(path)){
      const image=new Image();
      image.src=path;
      files.set(path,image.decode().then(()=>image).catch(()=>{
        files.delete(path);
        return null;
      }));
    }
    return files.get(path);
  }
  return async function photo(item){
    if(photos.has(item))return photos.get(item);
    const {photo:key}=item;
    let image;
    if(typeof key==='number'){
      const sheet=await load('/assets/store/products.webp');
      if(!sheet)return;
      const size=sheet.width/3;
      image=document.createElement('canvas');
      image.width=image.height=size;
      image.getContext('2d').drawImage(sheet,(key%3)*size+2,Math.floor(key/3)*size+2,size-4,size-4,0,0,size,size);
    }else if(key){
      image=await load('/assets/demo-'+key+'.webp');
    }
    if(image)photos.set(item,image);
    return image;
  };
}

// A configured latte has its own line. A later tap on the plain latte key
// still adds the base product at its original price.
export function cafeSale({amount,size,milk}){
  const configured={...latte,code:'latte-custom',cash:amount,card:Math.round(amount*1.03),
    options:size+', '+milk.toLowerCase()+' milk',shortName:'Latte · '+(size==='XL'?size:size[0])+' · '+milk,
    original:latte};
  return [{item:croissant,qty:1},{item:configured,qty:1}];
}
