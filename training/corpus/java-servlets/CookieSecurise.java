// CHEMIN: src/main/java/app/CookieSecurise.java
// ATTENDU: rien
@WebServlet("/CookieSecurise")
public class CookieSecurise extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    javax.servlet.http.Cookie c = new javax.servlet.http.Cookie("SomeCookie", "valeur");
    c.setSecure(true);
    c.setHttpOnly(true);
    response.addCookie(c);
  }
}
