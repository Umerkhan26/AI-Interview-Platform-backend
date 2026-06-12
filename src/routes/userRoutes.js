const express = require('express');
const {
  updateProfile,
  uploadAvatar,
  getProfile,
  changePassword,
  getAllUsers,
  updateUserStatus,
  updateUserPlan,
  deleteUser,
} = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { changePasswordRules } = require('../validators/authValidator');

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.post('/avatar', upload.single('avatar'), uploadAvatar);
router.put('/change-password', changePasswordRules, validate, changePassword);

router.get('/', authorize('admin'), getAllUsers);
router.put('/:id/status', authorize('admin'), updateUserStatus);
router.put('/:id/plan', authorize('admin'), updateUserPlan);
router.delete('/:id', authorize('admin'), deleteUser);

module.exports = router;
