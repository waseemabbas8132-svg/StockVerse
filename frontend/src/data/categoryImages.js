import natureHeroImg from '../assets/section img/images (1).jpg';
import jobsHeroImg from '../assets/section img/full-body-construction-worker-wearing-professional.jpg';
import techHeroImg from '../assets/section img/full-body-technology-professional-standing-beside-.jpg';
import educationHeroImg from '../assets/section img/full-body-university-student-standing-in-a-modern-.jpg';
import healthHeroImg from '../assets/section img/full-body-healthcare-professional-standing-in-a-br.jpg';
import foodHeroImg from '../assets/section img/full-body-professional-chef-standing-inside-a-mode.jpg';
import fitnessHeroImg from '../assets/section img/full-body-athletic-person-standing-in-a-modern-fit.jpg';
import sportsHeroImg from '../assets/section img/full-body-hiker-standing-on-a-breathtaking-mountai.jpg';
import moodsHeroImg from '../assets/section img/full-body-traveler-standing-on-golden-desert-sand-.jpg';
import travelHeroImg from '../assets/section img/full-body-explorer-standing-in-a-dramatic-volcanic.jpg';
import adventureHeroImg from '../assets/section img/full-body-mountaineer-standing-in-a-vast-snowy-mou.jpg';
import videoHeroImg from '../assets/section img/images (4).jpg';

// Real photo backgrounds for categories where a genuine content match exists
// in the section-image asset set (see CategoryPage.jsx and
// AllCategoriesPage.jsx, the two consumers) — categories without a fitting
// photo keep the plain brand-color card (CATEGORY_TAXONOMY's own `color`)
// rather than force a bad match.
export const CATEGORY_HERO_IMAGES = {
  'Nature and landscapes': natureHeroImg,
  'Jobs and careers': jobsHeroImg,
  'Science and technology': techHeroImg,
  Education: educationHeroImg,
  'Healthcare and medicine': healthHeroImg,
  'Food and drink': foodHeroImg,
  'Fitness and wellness': fitnessHeroImg,
  'Sports and recreation': sportsHeroImg,
  'Moods and feelings': moodsHeroImg,
  'Travel destinations': travelHeroImg,
  'Adventure videos': adventureHeroImg,
  '4k videos': videoHeroImg,
};
