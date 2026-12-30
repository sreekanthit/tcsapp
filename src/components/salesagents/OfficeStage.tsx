/** The frame around the 3D sales office: loads it on its own, with a caption like a video. */
import { Suspense, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, Typography, useMediaQuery } from '@mui/material';
import { Canvas } from '@react-three/fiber';
import { OfficeScene, type OfficeSceneProps } from '../../three/office/OfficeScene';

export default function OfficeStage({ caption, ...scene }: Omit<OfficeSceneProps, 'still'> & { caption: string }) {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  // Drawing stops while the office is scrolled out of view.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  return (
    <Box ref={box} data-testid="sales-office" role="img" aria-label={caption || 'The sales team at their desks'} sx={{ position: 'relative', isolation: 'isolate', height: { xs: 300, sm: 400, lg: 500 }, borderRadius: '18px', overflow: 'hidden', bgcolor: '#e9e1d3' }}>
      <Suspense fallback={<Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>}>
        <Canvas shadows dpr={[1, 1.75]} frameloop={seen ? 'always' : 'never'} camera={{ fov: 34, near: 0.05, far: 40, position: [0, 2.3, 6.5] }}>
          <OfficeScene {...scene} still={still} />
        </Canvas>
      </Suspense>
      {caption && (
        <Typography sx={{ position: 'absolute', left: 16, bottom: 14, right: 16, width: 'fit-content', maxWidth: 'calc(100% - 32px)', px: 1.5, py: 0.8, borderRadius: '10px', bgcolor: 'rgba(29,28,26,0.86)', color: '#fff', fontSize: { xs: 13, md: 15 }, fontWeight: 600, zIndex: 6 }}>
          {caption}
        </Typography>
      )}
    </Box>
  );
}
