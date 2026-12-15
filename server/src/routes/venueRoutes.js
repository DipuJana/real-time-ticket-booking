import { Router } from 'express';
import { venueController } from '../modules/event/controllers/venueController.js';
import { venueService } from '../modules/event/services/venueService.js';
import { venueRepository } from '../modules/event/repositories/venueRepository.js';
const router = Router();

// Initialize Dependencies
const VenueRepository = new venueRepository();
const VenueService = new venueService(VenueRepository);
const VenueController = new venueController(VenueService);

// venue Routes
import { authenticate } from '../modules/auth/middleware/auth.middleware.js';
import { requireRole } from '../modules/auth/middleware/role.middleware.js';

router.post('/createVenues', authenticate, requireRole('admin'), (req, res) => VenueController.createVenue(req, res));
router.get('/getVenues', authenticate, requireRole('admin'), (req, res) => VenueController.getAllVenues(req, res));
router.put('/updateVenues/:id', authenticate, requireRole('admin'), (req, res) => VenueController.updateVenue(req, res));
router.delete('/deleteVenues/:id', authenticate, requireRole('admin'), (req, res) => VenueController.deleteVenue(req, res));
export const venueRoutes = router;