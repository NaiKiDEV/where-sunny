import { createContext, type ReactNode, useContext } from 'react';
import { createPortal } from 'react-dom';

export const PanelFooterSlot = createContext<HTMLElement | null>(null);

export function PanelFooter({ children }: { children: ReactNode }) {
  const slot = useContext(PanelFooterSlot);
  const footer = <div className="panel-footer">{children}</div>;
  return slot ? createPortal(footer, slot) : footer;
}
