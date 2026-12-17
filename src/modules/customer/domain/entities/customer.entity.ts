import { CustomerInterface } from "../interface/customer.interface.js";

export type CreateCustomer = Omit<CustomerInterface, 'id'>
export type GetCustomer = Pick<CustomerInterface, 
'email' | 
'firstName' | 
'id' | 
'lastName' | 
'phone'>

export type GetCustomers = Pick<CustomerInterface, 
'email' | 
'firstName' | 
'id' | 
'lastName' | 
'phone'>

export type deleteCustomer = Omit<CustomerInterface, 'id'>