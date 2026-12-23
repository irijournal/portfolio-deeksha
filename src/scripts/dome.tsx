/** Mounts the drag-to-explore dome of paintings when the visitor gets near it (React loads only then). */
import { createRoot } from 'react-dom/client';
import DomeGallery from '../components/reactbits/DomeGallery';

type Item = { xs: string; m: string; l: string; alt: string };

document.querySelectorAll<HTMLElement>('[data-dome]').forEach((el) => {
  const small = matchMedia('(max-width: 900px)').matches;
  const items: Item[] = JSON.parse(el.dataset.dome || '[]');
  createRoot(el).render(
    <DomeGallery
      images={items.map((i) => ({ src: small ? i.xs : i.m, full: small ? i.m : i.l, alt: i.alt }))}
      grayscale={false} overlayBlurColor="#3a0603" imageBorderRadius="3px" openedImageBorderRadius="4px"
      openedImageWidth="min(560px, 82vw)" openedImageHeight="min(560px, 72vh)" fit={0.62} minRadius={520} segments={30} dragDampening={2.4}
    />,
  );
});
