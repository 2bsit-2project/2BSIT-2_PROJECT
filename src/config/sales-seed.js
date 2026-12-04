const DEFAULT_SALES = [
  { transno: 'TR000001', salesdate: '2010-06-27', custno: 'C0001', empno: '00005', status: 'Active', stamp: '2010-06-27T09:00:00.000Z' },
  { transno: 'TR000002', salesdate: '2010-07-05', custno: 'C0003', empno: '00005', status: 'Active', stamp: '2010-07-05T09:00:00.000Z' },
  { transno: 'TR000003', salesdate: '2010-07-05', custno: 'C0002', empno: '00015', status: 'Active', stamp: '2010-07-05T10:00:00.000Z' },
  { transno: 'TR000004', salesdate: '2010-07-07', custno: 'C0004', empno: '00017', status: 'Active', stamp: '2010-07-07T09:00:00.000Z' },
  { transno: 'TR000005', salesdate: '2010-07-09', custno: 'C0005', empno: '00019', status: 'Active', stamp: '2010-07-09T09:00:00.000Z' },
  { transno: 'TR000006', salesdate: '2010-07-07', custno: 'C0001', empno: '00005', status: 'Active', stamp: '2010-07-07T11:00:00.000Z' },
  { transno: 'TR000007', salesdate: '2010-07-07', custno: 'C0002', empno: '00015', status: 'Active', stamp: '2010-07-07T13:00:00.000Z' }
];

const DEFAULT_SALE_DETAILS = [
  { transno: 'TR000001', prodcode: 'AK0002', quantity: 10 },
  { transno: 'TR000001', prodcode: 'AM0003', quantity: 10 },
  { transno: 'TR000001', prodcode: 'MD0001', quantity: 10 },
  { transno: 'TR000001', prodcode: 'PC0002', quantity: 10 },
  { transno: 'TR000002', prodcode: 'NB0001', quantity: 5 },
  { transno: 'TR000002', prodcode: 'PR0001', quantity: 1 },
  { transno: 'TR000003', prodcode: 'PF0006', quantity: 1 },
  { transno: 'TR000004', prodcode: 'AP0001', quantity: 2 },
  { transno: 'TR000005', prodcode: 'MD0005', quantity: 1 },
  { transno: 'TR000005', prodcode: 'PR0002', quantity: 1 },
  { transno: 'TR000006', prodcode: 'PC0001', quantity: 2 },
  { transno: 'TR000007', prodcode: 'PF0003', quantity: 2 }
];

const DEFAULT_PAYMENTS = [
  { orno: 'OR000001', paydate: '2010-06-20', amount: 3284.7, transno: 'TR000001' },
  { orno: 'OR000002', paydate: '2010-07-05', amount: 1581.72, transno: 'TR000002' },
  { orno: 'OR000003', paydate: '2010-07-05', amount: 7.5, transno: 'TR000003' },
  { orno: 'OR000004', paydate: '2010-07-07', amount: 57.74, transno: 'TR000007' },
  { orno: 'OR000005', paydate: '2010-07-09', amount: 924.99, transno: 'TR000005' }
];

module.exports = {
  DEFAULT_SALES,
  DEFAULT_SALE_DETAILS,
  DEFAULT_PAYMENTS
};
