const express = require('express');
const {
  updateProfile,
  uploadAvatar,
  getProfile,
  completeOnboarding,
  changePassword,
  getAllUsers,
  updateUserStatus,
  updateUserPlan,
  deleteUser,
  createUser,
  exportMyData,
} = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { changePasswordRules, createUserRules } = require('../validators/authValidator');

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.put('/onboarding/complete', authorize('candidate'), completeOnboarding);
router.post('/avatar', upload.single('avatar'), uploadAvatar);
router.put('/change-password', changePasswordRules, validate, changePassword);
router.get('/export', exportMyData);

router.get('/', authorize('admin'), getAllUsers);
router.post('/', authorize('admin'), createUserRules, validate, createUser);
router.put('/:id/status', authorize('admin'), updateUserStatus);
router.put('/:id/plan', authorize('admin'), updateUserPlan);
router.delete('/:id', authorize('admin'), deleteUser);

module.exports = router;
