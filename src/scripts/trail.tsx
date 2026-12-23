/** Paintings that trail the mouse through the intro. Mouse only, so phones never download it. */
import { createRoot } from 'react-dom/client';
import ImageTrail from '../components/reactbits/ImageTrail';

document.querySelectorAll<HTMLElement>('[data-trail]').forEach((el) => {
  createRoot(el).render(<ImageTrail items={JSON.parse(el.dataset.trail || '[]')} size={168} aspectRatio={0.8} radius={2} threshold={95} lifetime={0.7} rotation={7} sizeVariance={0.35} exitScale={0.4} />);
});
