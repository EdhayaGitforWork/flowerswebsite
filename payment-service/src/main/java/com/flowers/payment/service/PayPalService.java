package com.flowers.payment.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class PayPalService {

    @Value("${paypal.client.id}")
    private String clientId;

    @Value("${paypal.client.secret}")
    private String clientSecret;

    private final RestTemplate restTemplate = new RestTemplate();

    private boolean isMock() {
        return "YOUR_PAYPAL_CLIENT_ID".equals(clientId) || "YOUR_PAYPAL_CLIENT_SECRET".equals(clientSecret) 
                || clientId.isBlank() || clientSecret.isBlank();
    }

    public Map<String, Object> createOrder(BigDecimal amount, String currency) {
        if (isMock()) {
            System.out.println("[PayPalService] Using MOCK PayPal Order creation");
            Map<String, Object> mockResponse = new HashMap<>();
            String orderId = "MOCK-" + UUID.randomUUID().toString();
            mockResponse.put("id", orderId);
            mockResponse.put("status", "CREATED");
            mockResponse.put("mock", true);
            mockResponse.put("approval_url", "http://localhost:5173/payment-success?token=" + orderId);
            return mockResponse;
        }

        try {
            String accessToken = getAccessToken();
            String url = "https://api-m.sandbox.paypal.com/v2/checkout/orders";

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.setBearerAuth(accessToken);

            Map<String, Object> orderRequest = new HashMap<>();
            orderRequest.put("intent", "CAPTURE");

            Map<String, Object> purchaseUnit = new HashMap<>();
            Map<String, Object> amountMap = new HashMap<>();
            amountMap.put("currency_code", currency);
            amountMap.put("value", amount.toString());
            purchaseUnit.put("amount", amountMap);
            orderRequest.put("purchase_units", List.of(purchaseUnit));

            Map<String, Object> applicationContext = new HashMap<>();
            applicationContext.put("return_url", "http://localhost:5173/payment-success");
            applicationContext.put("cancel_url", "http://localhost:5173/payment-cancel");
            orderRequest.put("application_context", applicationContext);

            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(orderRequest, headers);
            ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);
            Map body = response.getBody();

            String approvalUrl = "";
            if (body != null && body.containsKey("links")) {
                List<Map<String, String>> links = (List<Map<String, String>>) body.get("links");
                for (Map<String, String> link : links) {
                    if ("approve".equals(link.get("rel"))) {
                        approvalUrl = link.get("href");
                        break;
                    }
                }
            }

            Map<String, Object> result = new HashMap<>();
            result.put("id", body.get("id"));
            result.put("status", body.get("status"));
            result.put("approval_url", approvalUrl);
            result.put("mock", false);
            return result;
        } catch (Exception e) {
            throw new RuntimeException("Error communicating with PayPal API: " + e.getMessage(), e);
        }
    }

    public Map<String, Object> captureOrder(String orderId) {
        if (orderId.startsWith("MOCK-")) {
            System.out.println("[PayPalService] Using MOCK PayPal Order capture for: " + orderId);
            Map<String, Object> mockResponse = new HashMap<>();
            mockResponse.put("id", orderId);
            mockResponse.put("status", "COMPLETED");
            mockResponse.put("mock", true);
            return mockResponse;
        }

        try {
            String accessToken = getAccessToken();
            String url = "https://api-m.sandbox.paypal.com/v2/checkout/orders/" + orderId + "/capture";

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.setBearerAuth(accessToken);

            HttpEntity<String> entity = new HttpEntity<>("{}", headers);
            ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);
            Map body = response.getBody();

            Map<String, Object> result = new HashMap<>();
            result.put("id", body.get("id"));
            result.put("status", body.get("status"));
            result.put("mock", false);
            return result;
        } catch (Exception e) {
            throw new RuntimeException("Error capturing PayPal payment: " + e.getMessage(), e);
        }
    }

    private String getAccessToken() {
        String url = "https://api-m.sandbox.paypal.com/v1/oauth2/token";
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        String auth = clientId + ":" + clientSecret;
        String encodedAuth = Base64.getEncoder().encodeToString(auth.getBytes());
        headers.set("Authorization", "Basic " + encodedAuth);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("grant_type", "client_credentials");

        HttpEntity<MultiValueMap<String, String>> entity = new HttpEntity<>(body, headers);
        ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);
        return (String) response.getBody().get("access_token");
    }
}
