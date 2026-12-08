import { createContext, useContext } from 'react';
/**
 * v6.0: several page windows can show pages at once. Only the page window you work in (the active
 * one) answers app-wide commands such as "add a row" (Ctrl+Enter) or "add a build".
 */
export const WindowRoleContext = createContext<boolean>(true);
export const useIsActiveWindow = () => useContext(WindowRoleContext);
