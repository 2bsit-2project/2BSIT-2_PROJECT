const VALID_GENDERS = ['M', 'F'];

const DEFAULT_EMPLOYEES = [
  { empno: '00001', lastname: 'Smith', firstname: 'John', gender: 'M', birthdate: '1985-02-20', hiredate: '2010-05-11', sepdate: null, status: 'Active' },
  { empno: '00003', lastname: 'Smith', firstname: 'Jane', gender: 'F', birthdate: '1990-05-16', hiredate: '2010-05-11', sepdate: null, status: 'Active' },
  { empno: '00005', lastname: 'King', firstname: 'Don', gender: 'M', birthdate: '1986-02-14', hiredate: '2010-06-23', sepdate: null, status: 'Active' },
  { empno: '00007', lastname: 'Jenskin', firstname: 'Floyd', gender: 'M', birthdate: '1990-02-20', hiredate: '2010-05-30', sepdate: null, status: 'Active' },
  { empno: '00009', lastname: 'Cerudo', firstname: 'Bambie', gender: 'F', birthdate: '1983-06-23', hiredate: '2010-05-30', sepdate: null, status: 'Active' },
  { empno: '00011', lastname: 'Davis', firstname: 'Tom', gender: 'M', birthdate: '1989-12-16', hiredate: '2010-06-30', sepdate: null, status: 'Active' },
  { empno: '00013', lastname: 'Morris', firstname: 'Olive', gender: 'F', birthdate: '1991-07-21', hiredate: '2010-06-30', sepdate: null, status: 'Active' },
  { empno: '00015', lastname: 'Zulueta', firstname: 'Maggie', gender: 'F', birthdate: '1990-08-03', hiredate: '2010-07-05', sepdate: '2011-03-30', status: 'Inactive' },
  { empno: '00017', lastname: 'Celestino', firstname: 'Nelia', gender: 'F', birthdate: '1984-10-24', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00019', lastname: 'Esperanza', firstname: 'Nehemiah', gender: 'M', birthdate: '1982-02-21', hiredate: '2010-07-05', sepdate: '2014-04-28', status: 'Inactive' },
  { empno: '00021', lastname: 'Manchester', firstname: 'Chelie', gender: 'F', birthdate: '1988-12-07', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00023', lastname: 'Kline', firstname: 'Nicholas', gender: 'M', birthdate: '1992-01-21', hiredate: '2010-07-05', sepdate: '2010-12-23', status: 'Inactive' },
  { empno: '00025', lastname: 'Macapagal', firstname: 'Ivy', gender: 'F', birthdate: '1992-04-30', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00027', lastname: 'Blanche', firstname: 'Ernest', gender: 'M', birthdate: '1986-12-21', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00029', lastname: 'Chua', firstname: 'Evangeline', gender: 'F', birthdate: '1989-03-10', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00031', lastname: 'Lancaster', firstname: 'Greta', gender: 'F', birthdate: '1987-08-17', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00033', lastname: 'Parks', firstname: 'Nigel', gender: 'M', birthdate: '1993-06-23', hiredate: '2010-07-05', sepdate: null, status: 'Active' },
  { empno: '00035', lastname: 'Carlston', firstname: 'Voltaire', gender: 'F', birthdate: '1985-06-12', hiredate: '2010-07-21', sepdate: null, status: 'Active' },
  { empno: '00037', lastname: 'Silva', firstname: 'Yves', gender: 'M', birthdate: '1988-09-21', hiredate: '2010-07-21', sepdate: null, status: 'Active' },
  { empno: '00039', lastname: 'Geisert', firstname: 'William', gender: 'M', birthdate: '1980-03-03', hiredate: '2010-07-21', sepdate: null, status: 'Active' },
  { empno: '00041', lastname: 'Darwin', firstname: 'Helena', gender: 'F', birthdate: '1978-11-08', hiredate: '2010-09-01', sepdate: null, status: 'Active' },
  { empno: '00043', lastname: 'Love', firstname: 'Queen', gender: 'F', birthdate: '1983-11-29', hiredate: '2010-09-01', sepdate: null, status: 'Active' },
  { empno: '00045', lastname: 'Raven', firstname: 'Danny', gender: 'M', birthdate: '1984-02-15', hiredate: '2010-12-03', sepdate: null, status: 'Active' },
  { empno: '00047', lastname: 'Devito', firstname: 'Clint', gender: 'M', birthdate: '1981-06-07', hiredate: '2010-12-03', sepdate: null, status: 'Active' },
  { empno: '00049', lastname: 'Irving', firstname: 'Nancy', gender: 'F', birthdate: '1987-09-19', hiredate: '2010-12-03', sepdate: null, status: 'Active' },
  { empno: '00051', lastname: 'Baltimore', firstname: 'Fergie', gender: 'F', birthdate: '1986-10-10', hiredate: '2011-01-05', sepdate: null, status: 'Active' },
  { empno: '00053', lastname: 'Jones', firstname: 'Veronica', gender: 'F', birthdate: '1983-05-01', hiredate: '2011-01-05', sepdate: '2011-03-30', status: 'Inactive' },
  { empno: '00055', lastname: 'Travis', firstname: 'Ursula', gender: 'F', birthdate: '1987-06-07', hiredate: '2011-01-05', sepdate: null, status: 'Active' },
  { empno: '00057', lastname: 'Orleans', firstname: 'Sylvia', gender: 'F', birthdate: '1987-01-28', hiredate: '2011-01-05', sepdate: null, status: 'Active' },
  { empno: '00059', lastname: 'Sy', firstname: 'Alice', gender: 'F', birthdate: '1984-08-13', hiredate: '2011-01-05', sepdate: '2011-04-20', status: 'Inactive' },
  { empno: '00061', lastname: 'De Leon', firstname: 'Girlie', gender: 'F', birthdate: '1983-07-27', hiredate: '2011-01-05', sepdate: null, status: 'Active' },
  { empno: '00063', lastname: 'Grant', firstname: 'Albert', gender: 'M', birthdate: '1979-05-05', hiredate: '2011-01-05', sepdate: null, status: 'Active' }
];

module.exports = {
  VALID_GENDERS,
  DEFAULT_EMPLOYEES
};
