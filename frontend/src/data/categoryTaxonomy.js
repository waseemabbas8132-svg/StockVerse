// Single source of truth for nexora's content category taxonomy — 20 main
// categories × 24 subcategories each (480 total), shared by:
//   - the guest-facing category browse pages (CategoryPage.jsx,
//     LandingPage.jsx's "Browse all categories")
//   - the contributor-facing metadata forms (useAssetMetadataForm.js and
//     everything built on it: ImageDetailsDrawer, VideoDetailsDrawer,
//     ContributorContentDetail)
// so a category a contributor picks while uploading is EXACTLY what a
// customer can browse to — one taxonomy, not two independently-drifting
// lists. `color`/`blurb` are presentation-only (used by CategoryPage's hero
// banner); the contributor forms only need CATEGORIES / SUBCATEGORIES_BY_CATEGORY.
export const CATEGORY_TAXONOMY = {
  'Nature and landscapes': {
    color: '3d5a40',
    blurb: 'From forests to open skies, browse royalty-free nature and landscape photography for every season.',
    subcategories: ['Landscape', 'Mountains', 'Forests', 'Rivers', 'Lakes', 'Waterfalls', 'Oceans & Seas', 'Beaches', 'Deserts', 'Islands', 'Valleys', 'Caves', 'Volcanoes', 'Glaciers', 'Trees', 'Flowers', 'Plants', 'Wildlife', 'Birds', 'Insects', 'Sunrise', 'Sunset', 'Weather', 'Seasons'],
  },
  'Jobs and careers': {
    color: '2c3e50',
    blurb: 'Interviews, resumes and everyday moments from the modern workplace and career journey.',
    subcategories: ['Office', 'Business Meeting', 'Remote Work', 'Freelancer', 'Startup', 'CEO', 'Teamwork', 'Interview', 'Presentation', 'Construction', 'Engineering', 'Medical Staff', 'Teachers', 'Police', 'Firefighters', 'Agriculture', 'Factory Workers', 'Retail', 'Customer Support', 'IT Professionals', 'Finance', 'Lawyers', 'Hospitality', 'Career Growth'],
  },
  'Pets and animals': {
    color: '8a5a2a',
    blurb: 'Pets, wildlife and marine life photography for every animal lover and publisher.',
    subcategories: ['Dogs', 'Cats', 'Birds', 'Horses', 'Fish', 'Rabbits', 'Hamsters', 'Reptiles', 'Farm Animals', 'Wild Animals', 'Marine Animals', 'Insects', 'Baby Animals', 'Animal Portraits', 'Animal Families', 'Animal Action', 'Animal Feeding', 'Animal Sleeping', 'Zoo Animals', 'Safari Animals', 'Endangered Species', 'Exotic Pets', 'Pet Care', 'Animal Habitats'],
  },
  'Business and finance': {
    color: '1a1a2e',
    blurb: 'Office life, teamwork and finance imagery for corporate, startup and marketing use.',
    subcategories: ['Banking', 'Investment', 'Stock Market', 'Cryptocurrency', 'Budgeting', 'Accounting', 'Taxes', 'Savings', 'Loans', 'Insurance', 'Payments', 'Ecommerce', 'Marketing', 'Sales', 'Leadership', 'Analytics', 'Financial Charts', 'Success', 'Teamwork', 'Entrepreneurship', 'Small Business', 'Corporate', 'Economy', 'Real Estate'],
  },
  'Science and technology': {
    color: '4a5568',
    blurb: 'Computers, gadgets and futuristic concepts to power your technology and innovation stories.',
    subcategories: ['Artificial Intelligence', 'Robotics', 'Coding', 'Software Development', 'Cybersecurity', 'Data Science', 'Cloud Computing', 'Internet', 'Smartphones', 'Computers', 'Virtual Reality', 'Augmented Reality', 'Blockchain', 'Electronics', 'Laboratory', 'Chemistry', 'Physics', 'Biology', 'Astronomy', 'Space', 'Medical Technology', 'Nanotechnology', 'Renewable Energy', 'Innovation'],
  },
  Education: {
    color: '6b8e23',
    blurb: 'Classrooms, students and learning moments for schools, e-learning and educational publishing.',
    subcategories: ['Classroom', 'Students', 'Teachers', 'Books', 'Library', 'Online Learning', 'Graduation', 'School', 'College', 'University', 'Homework', 'Exams', 'Science Lab', 'Mathematics', 'Reading', 'Writing', 'Computer Learning', 'Language Learning', 'Art Education', 'Music Education', 'Preschool', 'Scholarship', 'Training', 'Workshops'],
  },
  Family: {
    color: 'd9b34b',
    blurb: 'Real family moments — parents, children and generations spending time together.',
    subcategories: ['Parents', 'Children', 'Newborn', 'Toddlers', 'Grandparents', 'Siblings', 'Multi-generation', 'Pregnancy', 'Adoption', 'Parenting', 'Family Time', 'Family Portrait', 'Family Vacation', 'Single Parent', 'Blended Family', 'Family Reunion', 'Family Dinner', 'Family Outdoors', 'Family Sports', 'Family Celebration', 'Twins', 'Family Pets', 'Family Home', 'Family Support'],
  },
  'Healthcare and medicine': {
    color: '2f6b6b',
    blurb: 'Healthcare, wellness and medical science imagery for clinics, publishers and campaigns.',
    subcategories: ['Hospital', 'Doctor', 'Nurse', 'Surgery', 'Dentist', 'Pharmacy', 'Medicine', 'Vaccination', 'Mental Health', 'Physical Therapy', 'Emergency Room', 'Laboratory', 'Medical Research', 'X-Ray', 'Elderly Care', 'Pediatrics', 'Nutrition', 'Fitness Health', 'First Aid', 'Medical Equipment', 'Telemedicine', 'Radiology', 'Pandemic', 'Wellness Check'],
  },
  'Food and drink': {
    color: 'a0522d',
    blurb: 'Fresh, delicious and beautifully styled food and drink photography for menus and campaigns.',
    subcategories: ['Fruits', 'Vegetables', 'Meat', 'Seafood', 'Bakery', 'Desserts', 'Fast Food', 'Fine Dining', 'Street Food', 'Coffee', 'Tea', 'Wine', 'Cocktails', 'Breakfast', 'Lunch', 'Dinner', 'Vegan Food', 'Barbecue', 'Cooking', 'Baking', 'Restaurant', 'Kitchen', 'Spices', 'Organic Food'],
  },
  'Seasonal and holiday': {
    color: 'a33b3b',
    blurb: 'Festive imagery for every holiday and season, from winter lights to autumn harvest.',
    subcategories: ['Christmas', 'New Year', 'Halloween', 'Thanksgiving', 'Easter', "Valentine's Day", 'Winter Holidays', 'Summer Season', 'Autumn Season', 'Spring Season', 'Hanukkah', 'Diwali', 'Ramadan', 'Eid', 'Independence Day', "Mother's Day", "Father's Day", "St. Patrick's Day", 'Carnival', 'Festive Decorations', 'Holiday Gifts', 'Holiday Lights', 'Holiday Feast', 'Fireworks'],
  },
  'Special occasions': {
    color: 'b5838d',
    blurb: 'Weddings, birthdays and milestone celebrations captured for editorial and greeting-card use.',
    subcategories: ['Wedding', 'Engagement', 'Birthday', 'Anniversary', 'Baby Shower', 'Graduation', 'Retirement Party', 'Bridal Shower', 'Housewarming', 'Prom', 'Quinceañera', 'Bar Mitzvah', 'Reunion', 'Farewell Party', 'Promotion Party', 'Gender Reveal', 'Renewal of Vows', 'Christening', 'Debut', 'Award Ceremony', 'Surprise Party', 'Costume Party', 'Gala Event', 'Milestone Celebration'],
  },
  'Fitness and wellness': {
    color: '2e8b57',
    blurb: 'Gym, yoga and mindful-living imagery for health, fitness and wellness brands.',
    subcategories: ['Gym Workout', 'Yoga', 'Running', 'Cycling', 'Weightlifting', 'Cardio', 'Meditation', 'Personal Training', 'Stretching', 'Pilates', 'CrossFit', 'Swimming Fitness', 'Home Workout', 'Outdoor Fitness', 'Nutrition Planning', 'Sports Recovery', 'Mental Wellness', 'Spa & Relaxation', 'Massage Therapy', 'Wellness Retreat', 'Healthy Lifestyle', 'Sleep Wellness', 'Hydration', 'Mindfulness'],
  },
  'Fashion and beauty': {
    color: 'c98a4b',
    blurb: 'Style, beauty and apparel photography for editorial and e-commerce use.',
    subcategories: ['Runway Fashion', 'Streetwear', 'Haute Couture', 'Makeup', 'Skincare', 'Hairstyling', 'Jewelry', 'Accessories', 'Footwear', 'Handbags', 'Sunglasses', 'Perfume', 'Nail Art', 'Bridal Fashion', 'Menswear', 'Kidswear', 'Plus Size Fashion', 'Vintage Fashion', 'Sustainable Fashion', 'Fashion Photography', 'Beauty Portrait', 'Cosmetics', 'Fashion Week', 'Personal Style'],
  },
  'Sports and recreation': {
    color: 'c9302c',
    blurb: 'Action, fitness and athletic imagery across every sport, indoor and outdoor.',
    subcategories: ['Football', 'Basketball', 'Baseball', 'Tennis', 'Golf', 'Swimming', 'Cycling', 'Running', 'Boxing', 'Martial Arts', 'Skiing', 'Snowboarding', 'Surfing', 'Skateboarding', 'Rock Climbing', 'Hiking', 'Fishing', 'Hunting', 'Volleyball', 'Rugby', 'Cricket', 'Table Tennis', 'Esports', 'Extreme Sports'],
  },
  'Moods and feelings': {
    color: '6c5b7b',
    blurb: 'Portraits and imagery that capture genuine human emotion and mood.',
    subcategories: ['Happiness', 'Sadness', 'Anger', 'Fear', 'Surprise', 'Love', 'Excitement', 'Calm', 'Stress', 'Anxiety', 'Confidence', 'Loneliness', 'Gratitude', 'Hope', 'Nostalgia', 'Confusion', 'Pride', 'Jealousy', 'Relief', 'Curiosity', 'Boredom', 'Contentment', 'Empathy', 'Determination'],
  },
  'Travel destinations': {
    color: '3a7d8c',
    blurb: 'Destinations, landmarks and journeys from around the world for every travel and tourism project.',
    subcategories: ['Beach Resorts', 'Mountains Travel', 'City Breaks', 'National Parks', 'Historical Sites', 'Islands Travel', 'Road Trips', 'Backpacking', 'Luxury Travel', 'Budget Travel', 'Cruise Travel', 'Safari Travel', 'Desert Travel', 'Countryside', 'Winter Destinations', 'Tropical Destinations', 'Cultural Landmarks', 'Religious Sites', 'Adventure Travel', 'Family Travel', 'Solo Travel', 'Honeymoon Travel', 'Airport & Flights', 'Local Markets'],
  },
  Architecture: {
    color: '6b7f8c',
    blurb: 'Buildings, interiors and urban design from around the world.',
    subcategories: ['Skyscrapers', 'Historic Buildings', 'Modern Architecture', 'Interior Design', 'Bridges', 'Monuments', 'Churches & Cathedrals', 'Castles', 'Residential Homes', 'Office Buildings', 'Stadiums', 'Museums', 'Staircases', 'Rooftops', 'Facades', 'Urban Planning', 'Construction Sites', 'Minimalist Design', 'Industrial Architecture', 'Ancient Ruins', 'Skylines', 'Doors & Windows', 'Courtyards', 'Sustainable Architecture'],
  },
  'Transportation videos': {
    color: '34495e',
    blurb: 'Cars, aviation, boats and trains in motion — footage for transportation and logistics stories.',
    subcategories: ['Cars', 'Trucks', 'Motorcycles', 'Bicycles', 'Trains', 'Subways', 'Buses', 'Airplanes', 'Helicopters', 'Boats', 'Ships', 'Yachts', 'Traffic', 'Highways', 'Electric Vehicles', 'Public Transport', 'Cargo Transport', 'Racing', 'Off-Road Vehicles', 'Delivery Vehicles', 'Emergency Vehicles', 'Vintage Vehicles', 'Autonomous Vehicles', 'Parking'],
  },
  'Adventure videos': {
    color: 'b06a35',
    blurb: 'Hiking, climbing and outdoor adventure footage for travel and lifestyle brands.',
    subcategories: ['Hiking', 'Mountain Climbing', 'Skydiving', 'Bungee Jumping', 'White Water Rafting', 'Scuba Diving', 'Snorkeling', 'Paragliding', 'Off-Road Driving', 'Camping', 'Backpacking Adventure', 'Zip Lining', 'Caving', 'Kayaking', 'Surfing Adventure', 'Trekking', 'Wildlife Safari Video', 'Desert Expedition', 'Jungle Exploration', 'Ice Climbing', 'Base Jumping', 'Mountain Biking', 'Sailing Adventure', 'Storm Chasing'],
  },
  '4k videos': {
    color: '1a1a1a',
    blurb: 'Crisp, high-resolution footage across every subject — nature, city and everything between.',
    subcategories: ['Nature 4K', 'City Timelapse', 'Aerial Drone Footage', 'Slow Motion', 'Ocean Waves 4K', 'Wildlife 4K', 'Space Footage', 'Macro Video', 'Night Sky 4K', 'Underwater 4K', 'Weather Footage', 'Sports Action 4K', 'Travel 4K', 'Food Videography', 'Abstract Motion', 'Fire & Smoke', 'Water Effects', 'Light Trails', 'Cloud Timelapse', 'Forest 4K', 'Cityscape Night', 'Rain Footage', 'Snow Footage', 'Sunset Timelapse'],
  },
};

export const CATEGORIES = Object.keys(CATEGORY_TAXONOMY);

export const SUBCATEGORIES_BY_CATEGORY = Object.fromEntries(
  CATEGORIES.map((name) => [name, CATEGORY_TAXONOMY[name].subcategories])
);
