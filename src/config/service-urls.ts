export const DOWNSTREAM_SERVICE_URLS = {
    customer:
        process.env.CUSTOMER_SERVICE_URL ||
        "http://localhost:8007",
    cart:
        process.env.CART_SERVICE_URL ||
        "http://localhost:8003",
    order:
        process.env.ORDER_SERVICE_URL ||
        "http://localhost:8004"
};
