import catalogue from "./_catalogue.json";
import type {HomeData,CreditCard,Offer,UserCard} from "./api-types";
export type {CreditCard,Offer} from "./api-types";
export const useGetHome=()=>({data:catalogue.home as unknown as HomeData,isLoading:false,error:null,refetch:()=>undefined});
export const useListCards=(_params?:unknown)=>({data:catalogue.cards as unknown as CreditCard[],isLoading:false});
export const useListMyCards=(_params?:unknown):{data:UserCard[]|undefined}=>({data:undefined});
export const useListMyOffers=(_params?:unknown):{data:Offer[]|undefined}=>({data:undefined});
export const getListMyCardsQueryKey=()=>[];
export const getListMyOffersQueryKey=()=>[];
