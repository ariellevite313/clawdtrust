// CHEMIN: src/main/java/app/CookieNonSecurise.java
// ATTENDU: Cookie sans attribut Secure
@WebServlet("/CookieNonSecurise")
public class CookieNonSecurise extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    javax.servlet.http.Cookie c = new javax.servlet.http.Cookie("SomeCookie", "valeur"); // VULN:config
    c.setPath(request.getRequestURI());
    response.addCookie(c);
  }
}
