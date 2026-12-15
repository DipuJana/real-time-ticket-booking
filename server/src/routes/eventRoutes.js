import {Router} from 'express';
import {eventController} from '../modules/event/controllers/eventController.js';
import {eventService} from '../modules/event/services/eventService.js';
import {eventRepository} from '../modules/event/repositories/eventRepositry.js';

const router = Router();

// Initialize Dependencies
const EventRepository = new eventRepository();
const EventService = new eventService(EventRepository);
const EventController = new eventController(EventService);

// event Routes
import { authenticate } from '../modules/auth/middleware/auth.middleware.js';
import { requireRole } from '../modules/auth/middleware/role.middleware.js';

router.post('/createEvents', authenticate, requireRole('admin'), (req, res) => EventController.createEvent(req, res));
router.get('/getEvents', authenticate, requireRole('admin'), (req, res) => EventController.getAllEvents(req, res));
router.get('/events/:id', authenticate, requireRole('admin'), (req, res) => EventController.getEventById(req, res));
router.put('/updateEvents/:id', authenticate, requireRole('admin'), (req, res) => EventController.updateEvent(req, res));
router.delete('/deleteEvents/:id', authenticate, requireRole('admin'), (req, res) => EventController.deleteEvent(req, res));

export const eventRoutes = router;