import { useEffect, useState } from 'react';
import { Toaster as Sonner } from 'sonner';
import { CheckCircle2, AlertTriangle, XCircle, Info, Loader2 } from 'lucide-react';

type ToasterProps = React.ComponentProps<typeof Sonner>;

/** Follows the Look setting (html[data-theme]), not the computer's own light/dark choice. */
function useLookTheme(): 'light' | 'dark' {
  const read = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const [t, setT] = useState<'light' | 'dark'>(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setT(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return t;
}

const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useLookTheme();
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CheckCircle2 className="w-4 h-4 text-success" />,
        error: <XCircle className="w-4 h-4 text-destructive" />,
        warning: <AlertTriangle className="w-4 h-4 text-warning" />,
        info: <Info className="w-4 h-4 text-info" />,
        loading: <Loader2 className="w-4 h-4 animate-spin text-primary" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'group toast wxp-toast group-[.toaster]:bg-card group-[.toaster]:text-card-foreground group-[.toaster]:border-border group-[.toaster]:shadow-xl group-[.toaster]:rounded-xl',
          title: 'font-semibold',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-md',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground group-[.toast]:rounded-md',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
