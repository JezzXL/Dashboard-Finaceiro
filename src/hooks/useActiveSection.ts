import { useEffect, useState } from 'react';

/**
 * Descobre qual seção da página está à vista, para destacar o item certo do menu.
 * `ids` são os ids dos elementos da página. Sem IntersectionObserver (navegadores muito antigos),
 * o item atual muda só quando o usuário clica no menu.
 */
export function useActiveSection<T extends string>(ids: readonly T[], initial: T) {
  const [active, setActive] = useState<T>(initial);
  const key = ids.join('|');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;

    const elements = key
      .split('|')
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);

    // Faixa fina na parte de cima da tela: a seção que a cruza é a "atual".
    const observer = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry) => setActive(entry.target.id as T));
      },
      { rootMargin: '-30% 0px -65% 0px' },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [key]);

  return [active, setActive] as const;
}
