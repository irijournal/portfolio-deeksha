/**
 * The Upgate collection: public-domain artworks used across the site.
 * Images come from Wikimedia Commons (faithful reproductions of public-domain 2D works).
 * Every piece is credited on /credits/. Add a work: drop a webp in public/art (+ public/art/m) and list it here.
 */
export type Artwork = { key: string; title: string; artist: string; year: string; medium: string; place: string; file: string; note: string };

const commons = (f: string) => `https://commons.wikimedia.org/wiki/File:${f.replace(/ /g, '_')}`;

export const ART: Artwork[] = [
  { key: 'starry', title: 'The Starry Night', artist: 'Vincent van Gogh', year: '1889', medium: 'Oil on canvas', place: 'Museum of Modern Art, New York', file: commons('Van Gogh - Starry Night - Google Art Project.jpg'), note: 'Our hero. Re-animated in WebGL: the spiral turns, the stars breathe, your cursor stirs the paint.' },
  { key: 'wave', title: 'Under the Wave off Kanagawa', artist: 'Katsushika Hokusai', year: 'c. 1830–32', medium: 'Woodblock print', place: 'Many impressions, e.g. The Met, New York', file: commons('Tsunami by hokusai 19th century.jpg'), note: 'Rhythm, repetition and one huge gesture — the best websites work the same way.' },
  { key: 'pearl', title: 'Girl with a Pearl Earring', artist: 'Johannes Vermeer', year: 'c. 1665', medium: 'Oil on canvas', place: 'Mauritshuis, The Hague', file: commons('1665 Girl with a Pearl Earring.jpg'), note: 'A brand is a face people remember. Light, gaze, one detail that shines.' },
  { key: 'lilies', title: 'Water Lilies', artist: 'Claude Monet', year: '1906', medium: 'Oil on canvas', place: 'Art Institute of Chicago', file: commons('Claude Monet - Water Lilies - 1906, Ryerson.jpg'), note: 'Monet painted one pond for 30 years. Care plans are our water lilies.' },
  { key: 'almond', title: 'Almond Blossom', artist: 'Vincent van Gogh', year: '1890', medium: 'Oil on canvas', place: 'Van Gogh Museum, Amsterdam', file: commons('Vincent van Gogh - Almond blossom - Google Art Project.jpg'), note: 'Painted to celebrate a new beginning. Growth, quietly.' },
  { key: 'hare', title: 'Young Hare', artist: 'Albrecht Dürer', year: '1502', medium: 'Watercolour and gouache', place: 'Albertina, Vienna', file: commons('Albrecht Dürer - Hare, 1502 - Google Art Project.jpg'), note: 'Every whisker on purpose. That is what “detail” means to us.' },
  { key: 'mondrian', title: 'Composition II in Red, Blue and Yellow', artist: 'Piet Mondrian', year: '1930', medium: 'Oil on canvas', place: 'Kunsthaus Zürich', file: commons('Piet Mondriaan, 1930 - Mondrian Composition II in Red, Blue, and Yellow.jpg'), note: 'The first UI designer, basically. Grids, hierarchy, restraint.' },
  { key: 'sunflowers', title: 'Sunflowers', artist: 'Vincent van Gogh', year: '1888', medium: 'Oil on canvas', place: 'National Gallery, London', file: commons('Vincent Willem van Gogh 127.jpg'), note: 'A still life that sells warmth. Good product pages do too.' },
  { key: 'redfuji', title: 'Fine Wind, Clear Morning (Red Fuji)', artist: 'Katsushika Hokusai', year: 'c. 1830–32', medium: 'Woodblock print', place: 'Many impressions, e.g. The Met, New York', file: commons('Red Fuji southern wind clear morning.jpg'), note: 'The summit. Where every launch is headed.' },
  { key: 'melencolia', title: 'Melencolia I', artist: 'Albrecht Dürer', year: '1514', medium: 'Engraving', place: 'Many impressions, e.g. The Met, New York', file: commons('Dürer Melancholia I.jpg'), note: 'An angel surrounded by tools, thinking. Our AI page’s patron saint.' },
  { key: 'babel', title: 'The Tower of Babel', artist: 'Pieter Bruegel the Elder', year: '1563', medium: 'Oil on panel', place: 'Kunsthistorisches Museum, Vienna', file: commons('Pieter Bruegel the Elder - The Tower of Babel (Vienna) - Google Art Project - edited.jpg'), note: 'A reminder to agree on scope before building upward.' },
  { key: 'kandinsky', title: 'Composition VIII', artist: 'Wassily Kandinsky', year: '1923', medium: 'Oil on canvas', place: 'Solomon R. Guggenheim Museum, New York', file: commons('Vassily Kandinsky, 1923 - Composition 8, huile sur toile, 140 cm x 201 cm, Musée Guggenheim, New York.jpg'), note: 'Systems that feel like music. That is good software.' },
  { key: 'haeckel', title: 'Discomedusae, plate 8', artist: 'Ernst Haeckel', year: '1904', medium: 'Lithograph, Kunstformen der Natur', place: 'Published in Leipzig', file: commons('Haeckel Discomedusae 8.jpg'), note: 'Nature’s own design system, documented beautifully.' },
  { key: 'ravivarma', title: 'There Comes Papa', artist: 'Raja Ravi Varma', year: '1893', medium: 'Oil on canvas', place: 'India', file: commons('Raja Ravi Varma, There Comes Papa (1893).jpg'), note: 'An Indian master of everyday warmth. Made for people, not for galleries.' },
];

export const artBy = (key: string) => ART.find((a) => a.key === key);
