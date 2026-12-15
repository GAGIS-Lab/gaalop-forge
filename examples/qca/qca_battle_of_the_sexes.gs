// **Code to optimize:**
// QCA | 2 qubits | Battle of the Sexes
// q1 = Alice, q2 = Bob. Angles in radians.
// Preserve the ordered geometric product J_dag * UA * UB * J.
j = ei1*ei2;
P1 = f1*f1T;
N1 = f1T*f1;
P2 = f2*f2T;
N2 = f2T*f2;
ket00 = P1*P2;
K = (f1+f1T)*(f2T-f2);
J = cos(gamma/2) + j*sin(gamma/2)*K;
coupled = J*ket00;
// Second Witt mode acts before the first.
phaseB = cos(phi2) + j*sin(phi2);
backB = cos(phi2) - j*sin(phi2);
UB = cos(theta2/2)*(phaseB*P2 + backB*N2) + sin(theta2/2)*(f2-f2T);
afterB = UB*coupled;
phaseA = cos(phi1) + j*sin(phi1);
backA = cos(phi1) - j*sin(phi1);
UA = cos(theta1/2)*(phaseA*P1 + backA*N1) + sin(theta1/2)*(f1-f1T);
afterA = UA*afterB;
J_dag = cos(gamma/2) - j*sin(gamma/2)*K;
?psi_final = J_dag*afterA;

// QCA basis amplitudes in order 00, 01, 10, 11.
// Each f_k . f_kT is 1/2. Four contractions give the factor 1/16.
// Contracting ei1 then ei2 extracts the j component.
vac00 = ket00*psi_final;
amp00 = 16*(f2 . (f2T . (f1 . (f1T . vac00))));
re00 = ei2 . (ei1 . (amp00*j));
im00 = ei2 . (ei1 . amp00);
?P00 = re00*re00 + im00*im00;

vac01 = ket00*f2*psi_final;
amp01 = 16*(f2 . (f2T . (f1 . (f1T . vac01))));
re01 = ei2 . (ei1 . (amp01*j));
im01 = ei2 . (ei1 . amp01);
?P01 = re01*re01 + im01*im01;

vac10 = ket00*f1*psi_final;
amp10 = 16*(f2 . (f2T . (f1 . (f1T . vac10))));
re10 = ei2 . (ei1 . (amp10*j));
im10 = ei2 . (ei1 . amp10);
?P10 = re10*re10 + im10*im10;

vac11 = ket00*f2*f1*psi_final;
amp11 = 16*(f2 . (f2T . (f1 . (f1T . vac11))));
re11 = ei2 . (ei1 . (amp11*j));
im11 = ei2 . (ei1 . amp11);
?P11 = re11*re11 + im11*im11;

// Coordinated outcomes pay (3,2) and (2,3).
?PayoffA = 3*P00 + 2*P11;
?PayoffB = 2*P00 + 3*P11;
// **Variable assignments:**
gamma=1.0471975511965976;
theta1=1.5707963267948966;
phi1=0.5235987755982988;
theta2=1.0471975511965976;
phi2=0.7853981633974483;
// **Multivectors to be visualized:**
:psi_final;
