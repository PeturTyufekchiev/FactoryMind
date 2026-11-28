import { createContext, useContext } from "react";
import { clayFactory } from "../domain/factories";
export const FactoryContext = createContext(clayFactory);
export const useFactory = () => useContext(FactoryContext);
