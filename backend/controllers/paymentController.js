const Payment = require('../models/Payment');
const Job = require('../models/Job');

// @desc    Get worker earnings and payment history
// @route   GET /api/payments/earnings
// @access  Private (Worker only)
exports.getWorkerEarnings = async (req, res) => {
  try {
    const payments = await Payment.find({ workerId: req.user.id })
      .populate('jobId', 'category')
      .populate('customerId', 'name')
      .sort({ createdAt: -1 });

    // Worker net payout (Total Job Amount minus 10% Platform Commission)
    const totalEarnings = payments
      .filter(p => p.status === 'Completed')
      .reduce((sum, p) => {
        const net = p.workerPayout !== undefined ? p.workerPayout : Math.round(p.amount * 0.90);
        return sum + net;
      }, 0);

    const totalCommission = payments
      .filter(p => p.status === 'Completed')
      .reduce((sum, p) => {
        const comm = p.commissionAmount !== undefined ? p.commissionAmount : Math.round(p.amount * 0.10);
        return sum + comm;
      }, 0);

    const pendingEarnings = payments
      .filter(p => p.status === 'Pending')
      .reduce((sum, p) => {
        const net = p.workerPayout !== undefined ? p.workerPayout : Math.round(p.amount * 0.90);
        return sum + net;
      }, 0);

    res.status(200).json({
      success: true,
      data: {
        totalEarnings,
        totalCommission,
        pendingEarnings,
        history: payments
      }
    });
  } catch (error) {
    console.error('Get Earnings Error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching earnings' });
  }
};
